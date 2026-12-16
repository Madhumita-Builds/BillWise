import asyncio
import logging
from datetime import datetime, timezone
from uuid import UUID

from app.core.celery_app import celery_app
from app.core.config import settings
from app.core.database import SessionLocal
from app.jobs.dunning import process_dunning_retries
from app.jobs.renewals import mark_overdue_invoices, process_due_renewals
from app.models.enums import NotificationStatus
from app.models.system import Notification
from app.services.notification_service import send_smtp_email

logger = logging.getLogger(__name__)


@celery_app.task(name="tasks.process_billing_renewals", bind=True, max_retries=3, default_retry_delay=60)
def process_billing_renewals_task(self):
    """Celery background worker task for scanning and renewing due subscriptions."""
    if settings.public_demo:
        return {"status": "disabled"}
    logger.info("Executing Celery task: process_billing_renewals_task")
    try:
        count = asyncio.run(process_due_renewals())
        logger.info("Celery task completed: %d subscriptions renewed", count)
        return {"renewed_count": count}
    except Exception as exc:
        logger.exception("process_billing_renewals_task failed: %s", exc)
        raise self.retry(exc=exc)


@celery_app.task(name="tasks.process_dunning_retries", bind=True, max_retries=3, default_retry_delay=60)
def process_dunning_retries_task(self, simulate_success: bool = False):
    """Celery background worker task for dunning retry execution."""
    if settings.public_demo:
        return {"status": "disabled"}
    logger.info("Executing Celery task: process_dunning_retries_task")
    try:
        count = asyncio.run(process_dunning_retries(simulate_success=simulate_success))
        logger.info("Celery task completed: %d invoices retried", count)
        return {"retried_count": count}
    except Exception as exc:
        logger.exception("process_dunning_retries_task failed: %s", exc)
        raise self.retry(exc=exc)


@celery_app.task(name="tasks.mark_overdue_invoices", bind=True, max_retries=3, default_retry_delay=60)
def mark_overdue_invoices_task(self):
    """Celery background worker task to mark past-due invoices as OVERDUE."""
    if settings.public_demo:
        return {"status": "disabled"}
    logger.info("Executing Celery task: mark_overdue_invoices_task")
    try:
        count = asyncio.run(mark_overdue_invoices())
        return {"overdue_count": count}
    except Exception as exc:
        logger.exception("mark_overdue_invoices_task failed: %s", exc)
        raise self.retry(exc=exc)


async def _deliver_notification(
    notification_id: str | None,
    recipient_email: str,
    subject: str,
    event_type: str,
    details: dict,
) -> str:
    async with SessionLocal() as session:
        notif = await session.get(Notification, UUID(notification_id)) if notification_id else None
        if notif and notif.status == NotificationStatus.SENT:
            return "already_sent"

        if event_type.startswith("auth."):
            return "ignored"
        if not settings.smtp_allowed:
            if notif:
                notif.status = NotificationStatus.MOCKED
                await session.commit()
            logger.info("[MOCK EMAIL] To: %s | Subject: %s | Event: %s", recipient_email, subject, event_type)
            return "mocked"

        try:
            await asyncio.to_thread(
                send_smtp_email,
                recipient_email=recipient_email,
                subject=subject,
                event_type=event_type,
                details=details,
            )
            if notif:
                notif.status = NotificationStatus.SENT
                notif.sent_at = datetime.now(timezone.utc)
                notif.error_message = None
                await session.commit()
            return "sent"
        except Exception as exc:
            if notif:
                notif.status = NotificationStatus.FAILED
                notif.error_message = str(exc)
                await session.commit()
            raise


@celery_app.task(name="tasks.send_billing_notification", bind=True, max_retries=3, default_retry_delay=30)
def send_billing_notification_task(
    self,
    recipient_email: str,
    subject: str,
    event_type: str,
    details: dict,
    notification_id: str | None = None,
):
    """Async email notification dispatcher with idempotent status tracking."""
    if settings.public_demo:
        return {"status": "disabled"}
    try:
        result_status = asyncio.run(
            _deliver_notification(notification_id, recipient_email, subject, event_type, details)
        )
        return {
            "status": result_status.upper(),
            "recipient": recipient_email,
            "subject": subject,
            "event_type": event_type,
        }
    except Exception as exc:
        logger.exception("Failed sending email to %s: %s", recipient_email, exc)
        raise self.retry(exc=exc)
