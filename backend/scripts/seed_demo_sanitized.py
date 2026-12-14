"""Sanitized demo dataset seed script with strictly fictional customer details.

Intended for isolated public demo / showcase environments only.
Does NOT delete existing records or modify production data.

Run from backend/:
    python -m scripts.seed_demo_sanitized
"""

import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import Customer, Plan, Subscription, User
from app.models.enums import SubscriptionStatus, UserRole
from app.repositories.plan_repository import PlanRepository
from app.repositories.user_repository import UserRepository

FICTIONAL_CUSTOMERS = [
    {
        "name": "Aarav Mehta",
        "email": "aarav.mehta@kaveri-cloud.example",
        "company_name": "Kaveri Cloud Systems",
        "plan_code": "pro",
        "status": SubscriptionStatus.ACTIVE,
    },
    {
        "name": "Diya Nair",
        "email": "diya.nair@deccan-ops.example",
        "company_name": "Deccan Ops Pvt Ltd",
        "plan_code": "starter",
        "status": SubscriptionStatus.ACTIVE,
    },
    {
        "name": "Rohan Kulkarni",
        "email": "rohan.kulkarni@sahyadri-labs.example",
        "company_name": "Sahyadri Analytics",
        "plan_code": "business",
        "status": SubscriptionStatus.PAST_DUE,
    },
]


async def seed_sanitized_demo() -> None:
    async with SessionLocal() as session:
        users = UserRepository(session)
        plans = PlanRepository(session)
        now = datetime.now(timezone.utc)

        for entry in FICTIONAL_CUSTOMERS:
            user = await users.get_by_email(entry["email"])
            if user is None:
                user = User(
                    email=entry["email"],
                    hashed_password=hash_password("demo_sandbox_only_123"),
                    role=UserRole.CUSTOMER,
                    is_active=True,
                )
                await users.add(user)

            customer = await users.get_customer_by_user_id(user.id)
            if customer is None:
                customer = Customer(
                    user_id=user.id,
                    name=entry["name"],
                    company_name=entry["company_name"],
                    billing_address="Bengaluru, Karnataka, India",
                )
                session.add(customer)
                await session.flush()

            plan = await plans.get_by_code(entry["plan_code"])
            if plan is not None:
                existing_sub = (
                    await session.execute(
                        select(Subscription).where(Subscription.customer_id == customer.id)
                    )
                ).scalar_one_or_none()
                if existing_sub is None:
                    session.add(
                        Subscription(
                            customer_id=customer.id,
                            plan_id=plan.id,
                            status=entry["status"],
                            current_period_start=now - timedelta(days=10),
                            current_period_end=now + timedelta(days=20),
                        )
                    )

        await session.commit()
    print("Sanitized fictional demo dataset seeded.")


async def main() -> None:
    try:
        await seed_sanitized_demo()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
