import asyncio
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
