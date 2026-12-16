import asyncio
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Customer, User
from app.models.enums import NotificationStatus
from app.models.system import Notification
from app.services.email_templates import render_email_template


def send_smtp_email(*, recipient_email: str, subject: str, event_type: str, details: dict | None = None) -> None:
    """Synchronous SMTP delivery helper used by Celery workers."""
    subj, text_body, html_body = render_email_template(event_type, subject, details)
    msg = EmailMessage()
    msg["Subject"] = subj
    msg["From"] = settings.smtp_from_email
    msg["To"] = recipient_email
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        if settings.smtp_use_tls:
            server.starttls()
        if settings.smtp_user:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


class NotificationService:
    """Records billing notifications in DB and dispatches async Celery tasks."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def commit_auth_email(
        self, *, recipient_email: str, subject: str, event_type: str, details: dict
    ) -> None:
        """Commit the digest before delivery. Keep the link out of Redis and history."""
        notice = Notification(
            recipient_email=recipient_email, subject=subject, event_type=event_type,
            details={}, status=NotificationStatus.PENDING if settings.smtp_allowed else NotificationStatus.MOCKED,
        )
        self.session.add(notice)
        await self.session.commit()
        if not settings.smtp_allowed:
            return
        try:
            await asyncio.to_thread(
                send_smtp_email, recipient_email=recipient_email, subject=subject,
                event_type=event_type, details=details,
            )
        except Exception:
            # SMTP errors can contain the message body. Never log or store them.
            notice.status = NotificationStatus.FAILED
        else:
            notice.status = NotificationStatus.SENT
            notice.sent_at = datetime.now(timezone.utc)
        await self.session.commit()

    async def log_and_dispatch(
        self,
        *,
        recipient_email: str,
        subject: str,
        event_type: str,
        details: dict | None = None,
    ) -> Notification:
        if event_type.startswith("auth."):
            raise ValueError("Auth messages require private delivery")
        allow_smtp = settings.smtp_allowed
        initial_status = (
            NotificationStatus.PENDING if allow_smtp else NotificationStatus.MOCKED
        )
        notification = Notification(
            recipient_email=recipient_email,
            subject=subject,
            event_type=event_type,
            status=initial_status,
            details=details or {},
        )
        self.session.add(notification)
        await self.session.flush()

        # Best-effort Celery enqueue; never fail the billing transaction if Redis is down
        if allow_smtp:
            try:
                from app.jobs.tasks import send_billing_notification_task

                send_billing_notification_task.delay(
                    recipient_email=recipient_email,
                    subject=subject,
                    event_type=event_type,
                    details=details or {},
                    notification_id=str(notification.id),
                )
            except Exception:
                pass

        return notification

    async def notify_customer(
        self,
        *,
        customer_id: uuid.UUID,
        subject: str,
        event_type: str,
        details: dict | None = None,
    ) -> Notification | None:
        stmt = (
            select(User.email)
            .join(Customer, Customer.user_id == User.id)
            .where(Customer.id == customer_id)
        )
        recipient_email = (await self.session.execute(stmt)).scalar_one_or_none()
        if not recipient_email:
            return None
        return await self.log_and_dispatch(
            recipient_email=recipient_email,
            subject=subject,
            event_type=event_type,
            details=details,
        )
