import uuid
from datetime import datetime, timedelta, timezone
from dateutil.relativedelta import relativedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.billing_math import calculate_proration
from app.models import BillingCycle, Customer, Invoice, InvoiceLineItem, Subscription, User
from app.models.enums import (
    BillingInterval,
    CycleStatus,
    InvoiceStatus,
    LedgerEntryType,
    LineItemKind,
    SubscriptionStatus,
)
from app.models.system import AuditLog, BillingEvent
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.plan_repository import PlanRepository
from app.repositories.subscription_repository import SubscriptionRepository
from app.services.catalog_service import CatalogError, CatalogService, compute_tax_minor
from app.services.ledger_service import LedgerService
from app.services.notification_service import NotificationService
from app.services.pdf_service import build_invoice_billing_snapshot
from app.services.subscription_state_machine import assert_transition


class PlanNotFoundError(Exception):
    pass


class InvalidSubscriptionStateError(Exception):
    pass


def next_period_end(start: datetime, interval: BillingInterval) -> datetime:
    """Calendar-safe period end calculation."""
    if interval == BillingInterval.YEARLY:
        return start + relativedelta(years=1)
    return start + relativedelta(months=1)


class SubscriptionService:
    """Business logic for subscriptions, lifecycle transitions, renewals, and proration."""

    def __init__(self, session: AsyncSession):
        self.session = session
        self.subscriptions = SubscriptionRepository(session)
        self.plans = PlanRepository(session)
        self.invoices = InvoiceRepository(session)
        self.ledger = LedgerService(session)
        self.catalog = CatalogService(session)
        self.notifications = NotificationService(session)

    async def _build_customer_billing_snapshot(self, customer_id: uuid.UUID) -> dict:
        customer = await self.session.get(Customer, customer_id)
        owner_email = ""
        if customer is not None:
            owner_user = await self.session.get(User, customer.user_id)
            if owner_user is not None:
                owner_email = owner_user.email
        return build_invoice_billing_snapshot(
            customer_name=customer.name if customer else None,
            customer_email=owner_email,
            customer_company=customer.company_name if customer else None,
            customer_address=customer.billing_address if customer else None,
            customer_gstin=customer.gstin if customer else None,
        )

    async def create_subscription(self, customer_id: uuid.UUID, plan_code: str) -> Subscription:
        subscription, _ = await self.subscribe_customer(customer_id, plan_code)
        return subscription

    async def get_subscription(self, subscription_id: uuid.UUID) -> Subscription | None:
        return await self.subscriptions.get(subscription_id)

    async def change_status(
        self,
        subscription_id: uuid.UUID,
        target: SubscriptionStatus,
        actor_user_id: uuid.UUID | None = None,
    ) -> Subscription:
        subscription = await self.subscriptions.get(subscription_id, lock=True)
        if subscription is None:
            raise LookupError(f"Subscription {subscription_id} not found")
        previous = subscription.status
        assert_transition(previous, target)

        now = datetime.now(timezone.utc)
        subscription.status = target
        if target == SubscriptionStatus.PAUSED:
            subscription.paused_at = now
        elif target == SubscriptionStatus.ACTIVE and previous == SubscriptionStatus.PAUSED:
            subscription.resumed_at = now
            if subscription.paused_at:
                paused_delta = now - subscription.paused_at
                subscription.current_period_end = subscription.current_period_end + paused_delta
        elif target == SubscriptionStatus.CANCELLED:
            subscription.cancelled_at = now
        elif target == SubscriptionStatus.EXPIRED:
            subscription.expired_at = now

        self.session.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="subscription.status_changed",
                entity_type="subscription",
                entity_id=str(subscription.id),
                details={"from": previous.value, "to": target.value},
            )
        )
        await self.session.commit()
        return await self.subscriptions.get(subscription.id)

    async def pause_subscription(
        self, subscription_id: uuid.UUID, actor_user_id: uuid.UUID | None = None
    ) -> Subscription:
        return await self.change_status(subscription_id, SubscriptionStatus.PAUSED, actor_user_id)

    async def resume_subscription(
        self, subscription_id: uuid.UUID, actor_user_id: uuid.UUID | None = None
    ) -> Subscription:
        return await self.change_status(subscription_id, SubscriptionStatus.ACTIVE, actor_user_id)

    async def cancel_subscription(
        self,
        subscription_id: uuid.UUID,
        immediate: bool = True,
        actor_user_id: uuid.UUID | None = None,
    ) -> Subscription:
        if immediate:
            sub = await self.change_status(
                subscription_id, SubscriptionStatus.CANCELLED, actor_user_id
            )
            await self.notifications.notify_customer(
                customer_id=sub.customer_id,
                subject="Subscription Cancelled",
                event_type="subscription.cancelled",
                details={"plan_name": sub.plan.name if sub.plan else "Subscription"},
            )
            await self.session.commit()
            return sub
        subscription = await self.subscriptions.get(subscription_id, lock=True)
        if subscription is None:
            raise LookupError(f"Subscription {subscription_id} not found")
        if subscription.status in (SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED):
            raise InvalidSubscriptionStateError(
                f"Cannot cancel subscription in '{subscription.status.value}' status"
            )
        subscription.cancel_at_period_end = True
        self.session.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="subscription.cancel_scheduled",
                entity_type="subscription",
                entity_id=str(subscription.id),
                details={"cancel_at_period_end": True},
            )
        )
        await self.session.commit()
        return await self.subscriptions.get(subscription.id)

    async def change_plan(
        self,
        subscription_id: uuid.UUID,
        new_plan_code: str,
        effective_at: datetime | None = None,
        actor_user_id: uuid.UUID | None = None,
    ) -> tuple[Subscription, Invoice | None]:
        """
        Switch subscription to a new plan mid-cycle.
        Calculates proration, generates an itemized invoice, records ledger & audit, and updates the plan.
        """
        subscription = await self.subscriptions.get(subscription_id, lock=True)
        if subscription is None:
            raise LookupError(f"Subscription {subscription_id} not found")

        if subscription.status not in (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING):
            raise InvalidSubscriptionStateError(
                f"Cannot change plan for subscription in '{subscription.status}' status"
            )

        new_plan = await self.plans.get_by_code(new_plan_code)
        if new_plan is None or not new_plan.is_active or new_plan.is_archived:
            raise PlanNotFoundError(new_plan_code)

        if new_plan.id == subscription.plan_id:
            raise ValueError(f"Subscription is already on plan '{new_plan_code}'")

        old_plan = subscription.plan
        now = effective_at or datetime.now(timezone.utc)
        invoice: Invoice | None = None

        if subscription.status == SubscriptionStatus.ACTIVE:
            effective_old_price = (
                subscription.agreed_price_minor
                if subscription.agreed_price_minor is not None
                else old_plan.price_minor
            )
            calc = calculate_proration(
                old_plan_name=old_plan.name,
                old_plan_price_minor=effective_old_price,
                new_plan_name=new_plan.name,
                new_plan_price_minor=new_plan.price_minor,
                period_start=subscription.current_period_start,
                period_end=subscription.current_period_end,
                change_at=now,
            )

            net_subtotal = max(0, calc.net_amount_due_minor)
            tax_rate = await self.catalog.get_default_tax_rate()
            tax_minor = compute_tax_minor(net_subtotal, tax_rate) if net_subtotal > 0 else 0
            total_minor = net_subtotal + tax_minor

            invoice_number = await self.invoices.generate_invoice_number()
            billing_snapshot = await self._build_customer_billing_snapshot(subscription.customer_id)
            invoice = Invoice(
                number=invoice_number,
                customer_id=subscription.customer_id,
                subscription_id=subscription.id,
                invoice_type="subscription",
                status=InvoiceStatus.PAID if total_minor <= 0 else InvoiceStatus.OPEN,
                currency=new_plan.currency,
                subtotal_minor=net_subtotal,
                discount_minor=0,
                tax_rate_percent=tax_rate if net_subtotal > 0 else None,
                tax_minor=tax_minor,
                total_minor=total_minor,
                paid_minor=total_minor if total_minor <= 0 else 0,
                billing_snapshot=billing_snapshot,
                issued_at=now,
                due_at=now,
                paid_at=now if total_minor <= 0 else None,
            )

            line_items = [
                InvoiceLineItem(
                    kind=(
                        LineItemKind.PRORATION_CHARGE
                        if item.amount_minor >= 0
                        else LineItemKind.PRORATION_CREDIT
                    ),
                    description=item.description,
                    amount_minor=item.amount_minor,
                )
                for item in calc.line_items
            ]

            await self.invoices.add(invoice, line_items)
            if total_minor > 0:
                await self.ledger.record(
                    customer_id=subscription.customer_id,
                    invoice_id=invoice.id,
                    entry_type=LedgerEntryType.INVOICE_CREATED,
                    amount_minor=total_minor,
                    currency=new_plan.currency,
                    reference_id=f"invoice:{invoice.id}",
                    description=f"Proration invoice {invoice.number} ({old_plan.name} -> {new_plan.name})",
                )
            elif calc.net_amount_due_minor < 0:
                await self.ledger.record(
                    customer_id=subscription.customer_id,
                    invoice_id=invoice.id,
                    entry_type=LedgerEntryType.CREDIT_ADJUSTMENT,
                    amount_minor=calc.net_amount_due_minor,
                    currency=new_plan.currency,
                    reference_id=f"invoice:{invoice.id}",
                    description=f"Downgrade proration credit on {invoice.number} ({old_plan.name} -> {new_plan.name})",
                )

        subscription.plan_id = new_plan.id
        subscription.plan = new_plan
        subscription.agreed_price_minor = new_plan.price_minor
        self.session.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="subscription.plan_changed",
                entity_type="subscription",
                entity_id=str(subscription.id),
                details={"old_plan": old_plan.code, "new_plan": new_plan.code},
            )
        )
        await self.session.commit()

        updated_sub = await self.subscriptions.get(subscription.id)
        if invoice is not None:
            invoice = await self.invoices.get_by_id(invoice.id)

        return updated_sub, invoice

    async def renew_subscription(
        self,
        subscription_id: uuid.UUID,
        effective_at: datetime | None = None,
    ) -> tuple[Subscription, Invoice | None]:
        """
        Idempotent end-of-period renewal:
        - If cancel_at_period_end is True, marks subscription CANCELLED.
        - Checks BillingCycle to prevent duplicate renewal invoices for the same period.
        - Rolls period forward using calendar-safe relativedelta and writes ledger + billing event.
        """
        subscription = await self.subscriptions.get(subscription_id, lock=True)
        if subscription is None:
            raise LookupError(f"Subscription {subscription_id} not found")

        now = effective_at or datetime.now(timezone.utc)
        if subscription.status not in (SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING):
            return subscription, None
        if (subscription.status == SubscriptionStatus.TRIALING
                and subscription.trial_ends_at and subscription.trial_ends_at > now):
            return subscription, None
        if subscription.current_period_end > now:
            return subscription, None

        if subscription.cancel_at_period_end:
            subscription.status = SubscriptionStatus.CANCELLED
            subscription.cancelled_at = now
            self.session.add(
                BillingEvent(
                    event_type="subscription.cancelled_at_period_end",
                    subscription_id=subscription.id,
                    status="succeeded",
                    payload={"cancelled_at": now.isoformat()},
                )
            )
            await self.session.commit()
            return subscription, None

        new_start = subscription.current_period_end
        new_end = next_period_end(new_start, subscription.plan.billing_interval)

        # Idempotency guard: check if a billing cycle already exists for this period_start
        existing_cycle_stmt = select(BillingCycle).where(
            BillingCycle.subscription_id == subscription.id,
            BillingCycle.period_start == new_start,
        )
        existing_cycle = (await self.session.execute(existing_cycle_stmt)).scalar_one_or_none()
        if existing_cycle is not None:
            return subscription, None

        if subscription.status == SubscriptionStatus.TRIALING:
            assert_transition(subscription.status, SubscriptionStatus.ACTIVE)
            subscription.status = SubscriptionStatus.ACTIVE

        max_cycle_stmt = select(func.coalesce(func.max(BillingCycle.cycle_number), 0)).where(
            BillingCycle.subscription_id == subscription.id
        )
        next_cycle_number = ((await self.session.execute(max_cycle_stmt)).scalar() or 0) + 1

        cycle = BillingCycle(
            subscription_id=subscription.id,
            plan_id=subscription.plan_id,
            cycle_number=next_cycle_number,
            period_start=new_start,
            period_end=new_end,
            status=CycleStatus.OPEN,
        )
        self.session.add(cycle)
        await self.session.flush()

        subscription.current_period_start = new_start
        subscription.current_period_end = new_end

        tax_rate = await self.catalog.get_default_tax_rate()
        subtotal_minor = (
            subscription.agreed_price_minor
            if subscription.agreed_price_minor is not None
            else subscription.plan.price_minor
        )
        tax_minor = compute_tax_minor(subtotal_minor, tax_rate)
        total_minor = subtotal_minor + tax_minor

        invoice_number = await self.invoices.generate_invoice_number()
        billing_snapshot = await self._build_customer_billing_snapshot(subscription.customer_id)
        invoice = Invoice(
            number=invoice_number,
            customer_id=subscription.customer_id,
            subscription_id=subscription.id,
            billing_cycle_id=cycle.id,
            invoice_type="subscription",
            status=InvoiceStatus.PAID if total_minor == 0 else InvoiceStatus.OPEN,
            currency=subscription.plan.currency,
            subtotal_minor=subtotal_minor,
            discount_minor=0,
            tax_rate_percent=tax_rate,
            tax_minor=tax_minor,
            total_minor=total_minor,
            paid_minor=total_minor if total_minor == 0 else 0,
            billing_snapshot=billing_snapshot,
            issued_at=now,
            due_at=new_start,
            paid_at=now if total_minor == 0 else None,
        )

        line_items = [
            InvoiceLineItem(
                kind=LineItemKind.BASE_FEE,
                description=f"Renewal fee for {subscription.plan.name} plan",
                amount_minor=subtotal_minor,
            )
        ]

        await self.invoices.add(invoice, line_items)
        if total_minor > 0:
            await self.ledger.record(
                customer_id=subscription.customer_id,
                invoice_id=invoice.id,
                entry_type=LedgerEntryType.SUBSCRIPTION_RENEWAL,
                amount_minor=total_minor,
                currency=subscription.plan.currency,
                reference_id=f"renewal:{subscription.id}:cycle:{next_cycle_number}",
                description=f"Renewal invoice {invoice.number} for {subscription.plan.name}",
            )

        self.session.add(
            BillingEvent(
                event_type="subscription.renewed",
                subscription_id=subscription.id,
                invoice_id=invoice.id,
                status="succeeded",
                payload={"cycle_number": next_cycle_number, "total_minor": total_minor},
            )
        )
        await self.notifications.notify_customer(
            customer_id=subscription.customer_id,
            subject=f"Subscription Renewed - Invoice {invoice.number}",
            event_type="subscription.renewed",
            details={
                "plan_name": subscription.plan.name,
                "invoice_number": invoice.number,
                "total_minor": total_minor,
            },
        )
        await self.session.commit()

        updated_sub = await self.subscriptions.get(subscription.id)
        reloaded_invoice = await self.invoices.get_by_id(invoice.id)
        return updated_sub, reloaded_invoice

    async def subscribe_customer(
        self,
        customer_id: uuid.UUID,
        plan_code: str,
        coupon_code: str | None = None,
        skip_trial: bool = False,
    ) -> tuple[Subscription, Invoice | None]:
        """Serialize signup and trial eligibility across both customer and staff requests."""
        plan = await self.plans.get_by_code(plan_code)
        if plan is None or not plan.is_active or plan.is_archived:
            raise PlanNotFoundError(plan_code)

        now = datetime.now(timezone.utc)
        owner = await self.session.scalar(
            select(Customer.id).where(Customer.id == customer_id).with_for_update()
        )
        if owner is None:
            raise CatalogError("Customer not found.")
        history = select(Subscription.id).where(Subscription.customer_id == customer_id)
        if await self.session.scalar(history.where(Subscription.status.notin_(
            [SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED]
        ))):
            raise CatalogError("An existing subscription must be changed or cancelled first.")

        prior_trial = await self.session.scalar(history.where(Subscription.trial_ends_at.is_not(None)))
        trial = (not skip_trial) and plan.trial_days > 0 and prior_trial is None
        if trial and coupon_code:
            raise CatalogError("Coupons cannot be combined with a free trial. Remove the coupon to start your trial.")
        period_end = now + timedelta(days=plan.trial_days) if trial else next_period_end(now, plan.billing_interval)

        subscription = Subscription(
            customer_id=customer_id,
            plan_id=plan.id,
            agreed_price_minor=plan.price_minor,
            status=SubscriptionStatus.TRIALING if trial else SubscriptionStatus.ACTIVE,
            trial_ends_at=period_end if trial else None,
            current_period_start=now,
            current_period_end=period_end,
        )
        await self.subscriptions.add(subscription)
        if trial:
            await self.session.commit()
            return await self.subscriptions.get(subscription.id), None

        cycle = BillingCycle(
            subscription_id=subscription.id,
            plan_id=plan.id,
            cycle_number=1,
            period_start=now,
            period_end=period_end,
            status=CycleStatus.OPEN,
        )
        self.session.add(cycle)
        await self.session.flush()

        invoice: Invoice | None = None
        if plan.price_minor > 0:
            subtotal_minor = plan.price_minor
            discount_minor = 0
            applied_coupon = None
            if coupon_code:
                coupon, discount_minor = await self.catalog.validate_and_apply_coupon(
                    coupon_code, subtotal_minor, plan_id=plan.id, increment_usage=True
                )
                applied_coupon = coupon.code

            taxable_minor = max(0, subtotal_minor - discount_minor)
            tax_rate = await self.catalog.get_default_tax_rate()
            tax_minor = compute_tax_minor(taxable_minor, tax_rate)
            total_minor = taxable_minor + tax_minor

            invoice_number = await self.invoices.generate_invoice_number()
            billing_snapshot = await self._build_customer_billing_snapshot(customer_id)
            invoice = Invoice(
                number=invoice_number,
                customer_id=customer_id,
                subscription_id=subscription.id,
                billing_cycle_id=cycle.id,
                invoice_type="subscription",
                status=InvoiceStatus.PAID if total_minor == 0 else InvoiceStatus.OPEN,
                currency=plan.currency,
                subtotal_minor=subtotal_minor,
                discount_minor=discount_minor,
                tax_rate_percent=tax_rate,
                tax_minor=tax_minor,
                total_minor=total_minor,
                paid_minor=total_minor if total_minor == 0 else 0,
                coupon_code=applied_coupon,
                billing_snapshot=billing_snapshot,
                issued_at=now,
                due_at=now,
                paid_at=now if total_minor == 0 else None,
            )
            line_items = [
                InvoiceLineItem(
                    kind=LineItemKind.BASE_FEE,
                    description=f"{plan.name} Plan ({plan.billing_interval.value})",
                    amount_minor=subtotal_minor,
                )
            ]
            if discount_minor > 0:
                line_items.append(
                    InvoiceLineItem(
                        kind=LineItemKind.DISCOUNT,
                        description=f"Coupon discount ({applied_coupon})",
                        amount_minor=-discount_minor,
                    )
                )
            await self.invoices.add(invoice, line_items)

            if total_minor > 0:
                await self.ledger.record(
                    customer_id=customer_id,
                    invoice_id=invoice.id,
                    entry_type=LedgerEntryType.INVOICE_CREATED,
                    amount_minor=total_minor,
                    currency=plan.currency,
                    reference_id=f"invoice:{invoice.id}",
                    description=f"Initial subscription invoice {invoice.number} for {plan.name}",
                )
            await self.notifications.notify_customer(
                customer_id=customer_id,
                subject=f"New Invoice {invoice.number}",
                event_type="invoice.created",
                details={"invoice_number": invoice.number, "total_minor": total_minor},
            )

        await self.session.commit()
        created_sub = await self.subscriptions.get(subscription.id)
        if invoice is not None:
            invoice = await self.invoices.get_by_id(invoice.id)
        return created_sub, invoice
