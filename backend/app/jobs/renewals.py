import logging
from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.core.database import SessionLocal
from app.models import Invoice, Subscription
from app.models.enums import InvoiceStatus, SubscriptionStatus
from app.models.system import BillingEvent
from app.services.subscription_service import SubscriptionService

logger = logging.getLogger(__name__)


async def process_due_renewals(reference_time: datetime | None = None) -> int:
    """
    Scans for active subscriptions and trials whose current_period_end <= reference_time
    and executes their renewal with per-subscription rollback isolation.
    Returns the count of renewed subscriptions.
    """
    now = reference_time or datetime.now(timezone.utc)
    renewed_count = 0

    async with SessionLocal() as session:
        stmt = (
            select(Subscription.id)
            .where(
                Subscription.status.in_([SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING]),
                Subscription.current_period_end <= now,
            )
        )
        result = await session.execute(stmt)
        due_subscription_ids = result.scalars().all()

        service = SubscriptionService(session)
        for sub_id in due_subscription_ids:
            try:
                sub, invoice = await service.renew_subscription(sub_id, effective_at=now)
                if invoice is None:
                    await session.rollback()  # release a stale scan row lock
                else:
                    renewed_count += 1
                    logger.info("Renewed subscription %s: generated invoice %s", sub.id, invoice.number)
            except (SQLAlchemyError, Exception) as exc:
                await session.rollback()
                logger.exception("Failed renewing subscription %s: %s", sub_id, exc)
                session.add(
                    BillingEvent(
                        event_type="subscription.renewal_failed",
                        subscription_id=sub_id,
                        status="failed",
                        error_message=str(exc),
                    )
                )
                await session.commit()

    return renewed_count


async def mark_overdue_invoices(reference_time: datetime | None = None) -> int:
    """Marks OPEN or PARTIALLY_PAID invoices past due_at as OVERDUE."""
    now = reference_time or datetime.now(timezone.utc)
    async with SessionLocal() as session:
        stmt = select(Invoice).where(
            Invoice.status.in_([InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID]),
            Invoice.due_at.is_not(None),
            Invoice.due_at < now,
        )
        invoices = (await session.execute(stmt)).scalars().all()
        for inv in invoices:
            inv.status = InvoiceStatus.OVERDUE
        if invoices:
            await session.commit()
        return len(invoices)
