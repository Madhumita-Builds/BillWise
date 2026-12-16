import asyncio
import secrets

from app.core.config import settings
from app.core.database import engine
from app.core.security import hash_password
import pytest
from sqlalchemy import select, update

from app.core.database import SessionLocal
from app.models import Customer, Subscription, User
from app.models.enums import SubscriptionStatus


async def _cleanup_shared_test_subscriptions() -> None:
    async with SessionLocal() as session:
        user_ids_stmt = select(User.id).where(
            User.email.in_(["developer@billwise.com", "customer@billwise.com"])
        )
        cust_ids_stmt = select(Customer.id).where(Customer.user_id.in_(user_ids_stmt))
        await session.execute(
            update(Subscription)
            .where(
                Subscription.customer_id.in_(cust_ids_stmt),
                Subscription.status.in_(
                    [
                        SubscriptionStatus.ACTIVE,
                        SubscriptionStatus.PAST_DUE,
                        SubscriptionStatus.PAUSED,
                        SubscriptionStatus.SUSPENDED,
                        SubscriptionStatus.TRIALING,
                    ]
                ),
            )
            .values(status=SubscriptionStatus.CANCELLED)
        )
        await session.commit()


@pytest.fixture(autouse=True)
def isolate_demo_customer_active_subscriptions(request):
    """Ensure shared test users start each async DB test without colliding subscriptions."""
    if request.node.get_closest_marker("anyio") is not None:
        asyncio.run(_cleanup_shared_test_subscriptions())
    yield

@pytest.fixture(scope="session", autouse=True)
def portal_passwords():
    """Never reset real accounts. These passwords exist only for this test run."""
    if settings.app_env != "test" or not engine.url.database.endswith("_test"):
        pytest.exit("Use APP_ENV=test and a disposable database ending in _test.", returncode=2)
    settings.razorpay_webhook_secret = secrets.token_urlsafe(32)
    passwords = {role: secrets.token_urlsafe(24) for role in ("admin", "staff", "customer")}

    async def prepare():
        async with SessionLocal() as session:
            for role, password in passwords.items():
                await session.execute(
                    update(User).where(User.email == f"{role}@billwise.com")
                    .values(hashed_password=hash_password(password))
                )
            await session.commit()

    asyncio.run(prepare())
    return passwords


@pytest.fixture
def auth_mail(monkeypatch):
    """Capture only the private email boundary. No network or broker needed."""
    from app.services import notification_service

    sent = {}
    monkeypatch.setattr(settings, "smtp_host", "mailpit")
    monkeypatch.setattr(notification_service, "send_smtp_email",
                        lambda **msg: sent.update(msg["details"]))
    monkeypatch.setattr("app.jobs.tasks.send_billing_notification_task.delay", lambda **kwargs: None)
    return sent
