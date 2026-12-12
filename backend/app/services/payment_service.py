import json
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.payment_gateway import get_payment_gateway
from app.models import Payment, Refund
from app.models.enums import (
    InvoiceStatus,
    LedgerEntryType,
    PaymentStatus,
    RefundStatus,
    SubscriptionStatus,
)
from app.models.system import AuditLog, IdempotencyKey
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.payment_repository import PaymentRepository
from app.repositories.subscription_repository import SubscriptionRepository
from app.services.ledger_service import LedgerService
from app.services.notification_service import NotificationService
from app.services.subscription_state_machine import can_transition


class WebhookSignatureVerificationError(Exception):
    pass


class PaymentService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.payments = PaymentRepository(session)
        self.invoices = InvoiceRepository(session)
        self.subscriptions = SubscriptionRepository(session)
        self.ledger = LedgerService(session)
        self.notifications = NotificationService(session)
        self.gateway = get_payment_gateway()

    async def create_payment_order_for_invoice(self, invoice_id: uuid.UUID) -> Payment:
        """Register an order with the payment gateway and persist a PENDING payment record."""
        invoice = await self.invoices.get_by_id(invoice_id)
        if not invoice:
            raise LookupError(f"Invoice {invoice_id} not found")

        if invoice.status == InvoiceStatus.PAID:
            raise ValueError(f"Invoice {invoice.number} is already paid")
        if invoice.status == InvoiceStatus.VOID:
            raise ValueError(f"Invoice {invoice.number} is void")

        payable_minor = invoice.outstanding_minor
        if payable_minor <= 0:
            raise ValueError(f"Invoice {invoice.number} has no outstanding balance")

        order_data = await self.gateway.create_order(
            amount_minor=payable_minor,
            currency=invoice.currency,
            receipt=invoice.number,
        )

        payment = Payment(
            invoice_id=invoice.id,
            amount_minor=payable_minor,
            currency=invoice.currency,
            gateway="razorpay",
            gateway_order_id=order_data["id"],
            status=PaymentStatus.PENDING,
        )
        await self.payments.add(payment)
        await self.session.commit()
        return payment

    async def record_payment(
        self,
        *,
        invoice_id: uuid.UUID,
        amount_minor: int,
        outcome: str = "succeeded",
        gateway: str = "manual",
        idempotency_key: str | None = None,
        failure_reason: str | None = None,
        actor_user_id: uuid.UUID | None = None,
    ) -> Payment:
        """Record a full or partial payment with idempotency and ledger integration."""
        if idempotency_key:
            existing_stmt = select(Payment).where(Payment.idempotency_key == idempotency_key)
            existing = (await self.session.execute(existing_stmt)).scalar_one_or_none()
            if existing is not None:
                return existing

        invoice = await self.invoices.get_by_id(invoice_id)
        if not invoice:
            raise LookupError(f"Invoice {invoice_id} not found")
        if invoice.status in (InvoiceStatus.PAID, InvoiceStatus.VOID, InvoiceStatus.DRAFT):
            raise ValueError(f"Cannot record payment for invoice in '{invoice.status.value}' status")
        if amount_minor <= 0:
            raise ValueError("Payment amount must be greater than zero")

        if outcome == "succeeded":
            outstanding = invoice.outstanding_minor
            if amount_minor > outstanding:
                raise ValueError(
                    f"Overpayment rejected: requested {amount_minor}, outstanding {outstanding}"
                )

        now = datetime.now(timezone.utc)
        is_success = outcome == "succeeded"
        payment = Payment(
            invoice_id=invoice.id,
            amount_minor=amount_minor,
            currency=invoice.currency,
            status=PaymentStatus.SUCCEEDED if is_success else PaymentStatus.FAILED,
            gateway=gateway,
            gateway_order_id=f"ord_{uuid.uuid4().hex[:12]}",
            gateway_payment_id=f"pay_{uuid.uuid4().hex[:12]}" if is_success else None,
            idempotency_key=idempotency_key,
            failure_reason=None if is_success else (failure_reason or "Payment failed"),
        )
        try:
            await self.payments.add(payment)
        except IntegrityError:
            await self.session.rollback()
            if idempotency_key:
                existing_stmt = select(Payment).where(Payment.idempotency_key == idempotency_key)
                existing = (await self.session.execute(existing_stmt)).scalar_one_or_none()
                if existing is not None:
                    return existing
            raise

        if is_success:
            invoice.paid_minor += amount_minor
            if invoice.paid_minor >= invoice.total_minor:
                invoice.status = InvoiceStatus.PAID
                invoice.paid_at = now
                await self._activate_subscription_if_needed(invoice, actor_user_id)
            else:
                invoice.status = InvoiceStatus.PARTIALLY_PAID

            await self.ledger.record(
                customer_id=invoice.customer_id,
                invoice_id=invoice.id,
                entry_type=LedgerEntryType.PAYMENT_SUCCESS,
                amount_minor=amount_minor,
                currency=invoice.currency,
                reference_id=f"payment:{payment.id}",
                description=f"Payment received for {invoice.number} via {gateway}",
            )
        else:
            await self.ledger.record(
                customer_id=invoice.customer_id,
                invoice_id=invoice.id,
                entry_type=LedgerEntryType.PAYMENT_FAILURE,
                amount_minor=amount_minor,
                currency=invoice.currency,
                reference_id=f"payment:{payment.id}",
                description=payment.failure_reason or "Payment failed",
            )

        self.session.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="payment.recorded",
                entity_type="payment",
                entity_id=str(payment.id),
                details={
                    "invoice_id": str(invoice.id),
                    "amount_minor": amount_minor,
                    "status": payment.status.value,
                    "gateway": gateway,
                },
            )
        )
        await self.notifications.notify_customer(
            customer_id=invoice.customer_id,
            subject=f"Payment {'Received' if is_success else 'Failed'} - {invoice.number}",
            event_type="payment.succeeded" if is_success else "payment.failed",
            details={
                "invoice_number": invoice.number,
                "amount_minor": amount_minor,
                "failure_reason": payment.failure_reason,
            },
        )
        await self.session.commit()
        return payment

    async def create_refund(
        self,
        *,
        payment_id: uuid.UUID,
        amount_minor: int,
        reason: str | None = None,
        actor_user_id: uuid.UUID | None = None,
    ) -> Refund:
        """Issue a full or partial refund against a succeeded payment."""
        payment = await self.session.get(Payment, payment_id)
        if not payment:
            raise LookupError(f"Payment {payment_id} not found")
        if payment.status not in (PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED):
            raise ValueError("Only succeeded payments can be refunded")
        if amount_minor <= 0:
            raise ValueError("Refund amount must be positive")

        refunded_sum_stmt = select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
            Refund.payment_id == payment.id,
            Refund.status == RefundStatus.SUCCEEDED,
        )
        already_refunded = (await self.session.execute(refunded_sum_stmt)).scalar() or 0
        refundable = payment.amount_minor - already_refunded
        if amount_minor > refundable:
            raise ValueError(f"Refund exceeds refundable balance ({refundable} minor units remaining)")

        refund = Refund(
            payment_id=payment.id,
            invoice_id=payment.invoice_id,
            amount_minor=amount_minor,
            currency=payment.currency,
            reason=reason or "Customer refund",
            status=RefundStatus.SUCCEEDED,
            gateway_refund_id=f"rfnd_{uuid.uuid4().hex[:12]}",
        )
        self.session.add(refund)
        await self.session.flush()

        if already_refunded + amount_minor >= payment.amount_minor:
            payment.status = PaymentStatus.REFUNDED

        invoice = await self.invoices.get_by_id(payment.invoice_id)
        if invoice:
            invoice.paid_minor = max(0, invoice.paid_minor - amount_minor)
            if invoice.paid_minor == 0:
                invoice.status = InvoiceStatus.OPEN
                invoice.paid_at = None
            elif invoice.paid_minor < invoice.total_minor:
                invoice.status = InvoiceStatus.PARTIALLY_PAID
                invoice.paid_at = None

            await self.ledger.record(
                customer_id=invoice.customer_id,
                invoice_id=invoice.id,
                entry_type=LedgerEntryType.REFUND,
                amount_minor=-amount_minor,
                currency=payment.currency,
                reference_id=f"refund:{refund.id}",
                description=f"Refund issued for {invoice.number}: {refund.reason}",
            )

        self.session.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="payment.refunded",
                entity_type="refund",
                entity_id=str(refund.id),
                details={"payment_id": str(payment.id), "amount_minor": amount_minor, "reason": refund.reason},
            )
        )
        await self.session.commit()
        return refund

    async def _activate_subscription_if_needed(
        self, invoice, actor_user_id: uuid.UUID | None = None
    ) -> None:
        if not invoice.subscription_id:
            return
        subscription = await self.subscriptions.get(invoice.subscription_id)
        if subscription and subscription.status in (
            SubscriptionStatus.TRIALING,
            SubscriptionStatus.PAST_DUE,
            SubscriptionStatus.SUSPENDED,
        ):
            if can_transition(subscription.status, SubscriptionStatus.ACTIVE):
                prev_status = subscription.status.value
                subscription.status = SubscriptionStatus.ACTIVE
                self.session.add(
                    AuditLog(
                        actor_user_id=actor_user_id,
                        action="dunning.recovered" if prev_status != "trialing" else "subscription.activated",
                        entity_type="subscription",
                        entity_id=str(subscription.id),
                        details={
                            "invoice_id": str(invoice.id),
                            "invoice_number": invoice.number,
                            "previous_status": prev_status,
                        },
                    )
                )

    async def process_webhook_event(self, raw_body: bytes, signature: str) -> dict:
        """Securely handle Razorpay webhook events with HMAC-SHA256, idempotency, and ledger."""
        if not self.gateway.verify_webhook_signature(raw_body, signature):
            raise WebhookSignatureVerificationError("Invalid webhook signature")

        event_data = json.loads(raw_body.decode("utf-8"))
        event_id = event_data.get("id") or f"evt_{uuid.uuid4().hex[:12]}"
        event_name = event_data.get("event")

        stmt = select(IdempotencyKey).where(IdempotencyKey.key == event_id)
        result = await self.session.execute(stmt)
        if result.scalar_one_or_none():
            return {"status": "ignored", "reason": "duplicate_event", "event_id": event_id}

        if event_name == "payment.captured":
            payload_entity = event_data["payload"]["payment"]["entity"]
            order_id = payload_entity.get("order_id")
            gateway_payment_id = payload_entity.get("id")

            payment = await self.payments.get_by_gateway_order_id(order_id)
            if payment and payment.status != PaymentStatus.SUCCEEDED:
                payment.status = PaymentStatus.SUCCEEDED
                payment.gateway_payment_id = gateway_payment_id

                invoice = await self.invoices.get_by_id(payment.invoice_id)
                if invoice:
                    now = datetime.now(timezone.utc)
                    invoice.paid_minor = min(invoice.total_minor, invoice.paid_minor + payment.amount_minor)
                    if invoice.paid_minor >= invoice.total_minor:
                        invoice.status = InvoiceStatus.PAID
                        invoice.paid_at = now
                        await self._activate_subscription_if_needed(invoice)
                    else:
                        invoice.status = InvoiceStatus.PARTIALLY_PAID

                    await self.ledger.record(
                        customer_id=invoice.customer_id,
                        invoice_id=invoice.id,
                        entry_type=LedgerEntryType.PAYMENT_SUCCESS,
                        amount_minor=payment.amount_minor,
                        currency=payment.currency,
                        reference_id=f"webhook:{event_id}",
                        description=f"Webhook payment captured for {invoice.number}",
                    )

        elif event_name == "payment.failed":
            payload_entity = event_data["payload"]["payment"]["entity"]
            order_id = payload_entity.get("order_id")
            error_desc = payload_entity.get("error_description", "Payment declined")

            payment = await self.payments.get_by_gateway_order_id(order_id)
            if payment:
                payment.status = PaymentStatus.FAILED
                payment.failure_reason = error_desc

                invoice = await self.invoices.get_by_id(payment.invoice_id)
                if invoice:
                    await self.ledger.record(
                        customer_id=invoice.customer_id,
                        invoice_id=invoice.id,
                        entry_type=LedgerEntryType.PAYMENT_FAILURE,
                        amount_minor=payment.amount_minor,
                        currency=payment.currency,
                        reference_id=f"webhook:{event_id}",
                        description=error_desc,
                    )
                    if invoice.subscription_id:
                        subscription = await self.subscriptions.get(invoice.subscription_id)
                        if subscription and subscription.status == SubscriptionStatus.ACTIVE:
                            if can_transition(subscription.status, SubscriptionStatus.PAST_DUE):
                                subscription.status = SubscriptionStatus.PAST_DUE
                                self.session.add(
                                    AuditLog(
                                        action="dunning.entered_past_due",
                                        entity_type="subscription",
                                        entity_id=str(subscription.id),
                                        details={
                                            "invoice_id": str(invoice.id),
                                            "invoice_number": invoice.number,
                                            "failure_reason": error_desc,
                                            "attempt": payment.attempt_number,
                                        },
                                    )
                                )

        self.session.add(
            IdempotencyKey(
                key=event_id,
                request_path="/api/webhooks/razorpay",
                request_hash="webhook_verified",
                response_status=200,
                response_body={"processed": True, "event": event_name},
            )
        )
        await self.session.commit()
        return {"status": "processed", "event_id": event_id, "event_name": event_name}

    async def simulate_invoice_payment(
        self,
        invoice_id: uuid.UUID,
        outcome: str,
        actor_user_id: uuid.UUID | None = None,
    ) -> str:
        """Simulate a payment outcome ('succeeded' or 'failed') for an invoice."""
        if outcome not in ("succeeded", "failed"):
            raise ValueError("outcome must be 'succeeded' or 'failed'")

        invoice = await self.invoices.get_by_id(invoice_id)
        if not invoice:
            raise LookupError(f"Invoice {invoice_id} not found")

        subscription = (
            await self.subscriptions.get(invoice.subscription_id)
            if invoice.subscription_id
            else None
        )
        now = datetime.now(timezone.utc)

        if outcome == "succeeded":
            if invoice.status == InvoiceStatus.PAID:
                return "Invoice is already marked as PAID."

            payable = invoice.outstanding_minor or invoice.total_minor
            payment = Payment(
                invoice_id=invoice.id,
                amount_minor=payable,
                currency=invoice.currency,
                gateway="fake",
                gateway_order_id=f"order_sim_{uuid.uuid4().hex[:10]}",
                gateway_payment_id=f"pay_sim_{uuid.uuid4().hex[:10]}",
                status=PaymentStatus.SUCCEEDED,
            )
            await self.payments.add(payment)

            invoice.paid_minor = invoice.total_minor
            invoice.status = InvoiceStatus.PAID
            invoice.paid_at = now

            await self.ledger.record(
                customer_id=invoice.customer_id,
                invoice_id=invoice.id,
                entry_type=LedgerEntryType.PAYMENT_SUCCESS,
                amount_minor=payable,
                currency=invoice.currency,
                reference_id=f"sim:{payment.id}",
                description=f"Simulated payment succeeded for {invoice.number}",
            )

            await self._activate_subscription_if_needed(invoice, actor_user_id)
            await self.notifications.notify_customer(
                customer_id=invoice.customer_id,
                subject=f"Payment Confirmed - {invoice.number}",
                event_type="payment.succeeded",
                details={"invoice_number": invoice.number, "amount_minor": payable},
            )
            await self.session.commit()
            return "Payment simulation succeeded! Invoice marked as PAID, subscription ACTIVE."

        if invoice.status == InvoiceStatus.PAID:
            raise ValueError("Cannot simulate payment failure on an already PAID invoice.")

        payment = Payment(
            invoice_id=invoice.id,
            amount_minor=invoice.outstanding_minor or invoice.total_minor,
            currency=invoice.currency,
            gateway="fake",
            gateway_order_id=f"order_sim_fail_{uuid.uuid4().hex[:10]}",
            status=PaymentStatus.FAILED,
            failure_reason="Simulated card decline",
        )
        await self.payments.add(payment)

        await self.ledger.record(
            customer_id=invoice.customer_id,
            invoice_id=invoice.id,
            entry_type=LedgerEntryType.PAYMENT_FAILURE,
            amount_minor=payment.amount_minor,
            currency=invoice.currency,
            reference_id=f"sim_fail:{payment.id}",
            description="Simulated card decline",
        )

        if subscription and subscription.status == SubscriptionStatus.ACTIVE:
            if can_transition(subscription.status, SubscriptionStatus.PAST_DUE):
                subscription.status = SubscriptionStatus.PAST_DUE
                self.session.add(
                    AuditLog(
                        actor_user_id=actor_user_id,
                        action="dunning.entered_past_due",
                        entity_type="subscription",
                        entity_id=str(subscription.id),
                        details={
                            "invoice_id": str(invoice.id),
                            "invoice_number": invoice.number,
                            "failure_reason": "Simulated card decline",
                            "simulated": True,
                        },
                    )
                )

        await self.notifications.notify_customer(
            customer_id=invoice.customer_id,
            subject=f"Payment Failed - {invoice.number}",
            event_type="payment.failed",
            details={"invoice_number": invoice.number, "failure_reason": "Simulated card decline"},
        )
        await self.session.commit()
        return "Payment simulation failed! Subscription transitioned to PAST_DUE (Dunning Grace Period active)."
