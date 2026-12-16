import uuid
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.payment_gateway import get_payment_gateway
from app.models.enums import InvoiceStatus, PaymentStatus, SubscriptionStatus
from app.models.invoice import Invoice
from app.models.payment import Payment
from app.models.system import AuditLog
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.payment_repository import PaymentRepository
from app.repositories.subscription_repository import SubscriptionRepository
from app.services.payment_service import PaymentService
from app.services.subscription_state_machine import assert_transition

MAX_DUNNING_ATTEMPTS = 3
RETRY_INTERVAL_DAYS = [1, 3, 5]
RECOVERABLE_INVOICE_STATUSES = (
    InvoiceStatus.OPEN,
    InvoiceStatus.PARTIALLY_PAID,
    InvoiceStatus.OVERDUE,
)


class DunningService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.invoices = InvoiceRepository(session)
        self.subscriptions = SubscriptionRepository(session)
        self.payments = PaymentRepository(session)
        self.payment_service = PaymentService(session)
        self.gateway = get_payment_gateway()

    async def execute_dunning_retry(
        self,
        invoice_id: uuid.UUID,
        simulate_success: bool = False,
        failure_reason: str = "Card declined on automated retry",
    ) -> dict:
        """Executes a dunning retry attempt using centralized PaymentService settlement."""
        if simulate_success and not settings.fake_gateway_mode:
            raise ValueError(
                "Cannot settle dunning retry as succeeded without provider confirmation when fake_gateway_mode is disabled."
            )

        invoice = (
            await self.session.execute(
                select(Invoice).where(Invoice.id == invoice_id).with_for_update()
            )
        ).scalar_one_or_none()
        if not invoice:
            raise LookupError(f"Invoice {invoice_id} not found")

        if invoice.status not in RECOVERABLE_INVOICE_STATUSES:
            return {
                "status": "skipped",
                "reason": f"Invoice is already {invoice.status.value}",
                "invoice_number": invoice.number,
            }

        payable_minor = invoice.outstanding_minor
        if payable_minor <= 0:
            now = datetime.now(timezone.utc)
            invoice.status = InvoiceStatus.PAID
            invoice.paid_at = invoice.paid_at or now
            await self.session.commit()
            return {
                "status": "skipped",
                "reason": "Invoice has no outstanding balance",
                "invoice_number": invoice.number,
            }

        subscription = await self.subscriptions.get(invoice.subscription_id)
        if not subscription:
            raise LookupError(f"Subscription {invoice.subscription_id} not found")

        existing_payments = await self.payments.get_by_invoice_id(invoice.id)
        latest_attempt_number = max(
            [p.attempt_number for p in existing_payments], default=0
        )

        # 1. Check if retries are already exhausted
        if latest_attempt_number >= MAX_DUNNING_ATTEMPTS:
            if subscription.status == SubscriptionStatus.PAST_DUE:
                assert_transition(subscription.status, SubscriptionStatus.SUSPENDED)
                subscription.status = SubscriptionStatus.SUSPENDED
                self.session.add(
                    AuditLog(
                        action="dunning.exhausted_suspended",
                        entity_type="subscription",
                        entity_id=str(subscription.id),
                        details={
                            "invoice_id": str(invoice.id),
                            "invoice_number": invoice.number,
                            "total_attempts": latest_attempt_number,
                        },
                    )
                )
                await self.session.commit()

            return {
                "status": "exhausted",
                "subscription_status": subscription.status.value,
                "invoice_number": invoice.number,
                "attempts": latest_attempt_number,
            }

        # 2. Execute the next attempt (idempotent per invoice + attempt_number)
        next_attempt_number = latest_attempt_number + 1
        idempotency_key = f"dunning:{invoice.id}:attempt:{next_attempt_number}"
        existing_idem = (
            await self.session.execute(
                select(Payment).where(Payment.idempotency_key == idempotency_key)
            )
        ).scalar_one_or_none()
        if existing_idem is not None:
            return {
                "status": "skipped",
                "reason": "Duplicate dunning attempt ignored",
                "invoice_number": invoice.number,
                "attempt": next_attempt_number,
            }

        order_data = await self.gateway.create_order(
            amount_minor=payable_minor,
            currency=invoice.currency,
            receipt=f"{invoice.number}-R{next_attempt_number}",
        )

        gateway_name = "fake" if settings.fake_gateway_mode else "razorpay"
        payment_attempt = Payment(
            invoice_id=invoice.id,
            amount_minor=payable_minor,
            currency=invoice.currency,
            gateway=gateway_name,
            gateway_order_id=order_data["id"],
            gateway_payment_id=f"pay_dun_{uuid.uuid4().hex[:12]}" if simulate_success else None,
            idempotency_key=idempotency_key,
            status=PaymentStatus.SUCCEEDED if simulate_success else PaymentStatus.FAILED,
            attempt_number=next_attempt_number,
            failure_reason=None if simulate_success else failure_reason,
        )
        await self.payments.add(payment_attempt)

        if simulate_success:
            await self.payment_service.apply_payment_settlement(
                invoice=invoice,
                amount_minor=payable_minor,
                outcome="succeeded",
                ledger_reference_id=f"dunning:{payment_attempt.id}",
                ledger_description=f"Dunning recovery payment for {invoice.number} (attempt {next_attempt_number})",
            )
            await self.session.commit()
            await self.payment_service._dispatch_post_commit_notification(
                customer_id=invoice.customer_id,
                subject=f"Payment Retry Succeeded - {invoice.number}",
                event_type="dunning.retry",
                details={
                    "invoice_number": invoice.number,
                    "attempt": next_attempt_number,
                    "amount_minor": payable_minor,
                    "outcome": "recovered",
                },
            )
            reloaded_sub = await self.subscriptions.get(subscription.id)
            return {
                "status": "recovered",
                "subscription_status": reloaded_sub.status.value if reloaded_sub else subscription.status.value,
                "invoice_number": invoice.number,
                "recovered_amount_minor": payable_minor,
                "attempt": next_attempt_number,
            }

        await self.payment_service.apply_payment_settlement(
            invoice=invoice,
            amount_minor=payable_minor,
            outcome="failed",
            ledger_reference_id=f"dunning_fail:{payment_attempt.id}",
            ledger_description=f"Dunning retry {next_attempt_number} failed for {invoice.number}: {failure_reason}",
            failure_reason=failure_reason,
        )

        if next_attempt_number >= MAX_DUNNING_ATTEMPTS:
            if subscription.status == SubscriptionStatus.PAST_DUE:
                assert_transition(subscription.status, SubscriptionStatus.SUSPENDED)
                subscription.status = SubscriptionStatus.SUSPENDED
            self.session.add(
                AuditLog(
                    action="dunning.exhausted_suspended",
                    entity_type="subscription",
                    entity_id=str(subscription.id),
                    details={
                        "invoice_id": str(invoice.id),
                        "invoice_number": invoice.number,
                        "total_attempts": next_attempt_number,
                        "failure_reason": failure_reason,
                    },
                )
            )
            await self.session.commit()
            return {
                "status": "exhausted",
                "subscription_status": subscription.status.value,
                "invoice_number": invoice.number,
                "attempt": next_attempt_number,
            }

        self.session.add(
            AuditLog(
                action="dunning.retry_failed",
                entity_type="subscription",
                entity_id=str(subscription.id),
                details={
                    "invoice_id": str(invoice.id),
                    "invoice_number": invoice.number,
                    "attempt": next_attempt_number,
                    "failure_reason": failure_reason,
                },
            )
        )
        await self.session.commit()
        await self.payment_service._dispatch_post_commit_notification(
            customer_id=invoice.customer_id,
            subject=f"Payment Retry Failed - {invoice.number}",
            event_type="dunning.retry",
            details={
                "invoice_number": invoice.number,
                "attempt": next_attempt_number,
                "outcome": "retry_failed",
                "failure_reason": failure_reason,
            },
        )
        return {
            "status": "retry_failed",
            "subscription_status": subscription.status.value,
            "invoice_number": invoice.number,
            "attempt": next_attempt_number,
        }
