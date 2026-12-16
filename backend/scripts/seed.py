"""Seed product, plans, taxes, coupons, admin, staff, and demo customer.
Safe to run repeatedly (idempotent get-or-create/update).

Run from the backend/ folder:  python -m scripts.seed
"""

import asyncio
import secrets

from app.core.config import settings
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import (
    Coupon,
    Customer,
    Invoice,
    InvoiceLineItem,
    Plan,
    Product,
    Subscription,
    TaxConfiguration,
    User,
)
from app.models.enums import (
    BillingInterval,
    DiscountKind,
    InvoiceStatus,
    LedgerEntryType,
    LineItemKind,
    SubscriptionStatus,
    UserRole,
)
from app.repositories.invoice_repository import InvoiceRepository
from app.repositories.plan_repository import PlanRepository
from app.repositories.user_repository import UserRepository
from app.services.catalog_service import compute_tax_minor
from app.services.ledger_service import LedgerService

PLANS = [
    {
        "code": "free",
        "name": "Free",
        "price_minor": 0,
        "trial_days": 0,
        "description": "Sandbox tier for evaluation and testing.",
        "features": ["1 Cloud Server", "Basic Billing", "Community Support"],
    },
    {
        "code": "starter",
        "name": "Starter",
        "price_minor": 49_900,
        "trial_days": 14,
        "description": "For growing teams and early-stage SaaS apps.",
        "features": ["2 Cloud Servers", "4 vCPU Quota", "PDF Tax Invoices", "Email Support"],
    },
    {
        "code": "pro",
        "name": "Pro",
        "price_minor": 149_900,
        "trial_days": 14,
        "description": "Production-grade billing with load balancing and dunning.",
        "features": ["5 Cloud Servers", "16 vCPU Quota", "Load Balancers Unlocked", "Priority Support"],
    },
    {
        "code": "business",
        "name": "Business",
        "price_minor": 499_900,
        "trial_days": 14,
        "description": "High-scale infrastructure and multi-team controls.",
        "features": ["20 Cloud Servers", "64 vCPU Quota", "Load Balancers Unlocked", "Dedicated SLA"],
    },
    {
        "code": "enterprise",
        "name": "Enterprise",
        "price_minor": 1_499_900,
        "trial_days": 0,
        "description": "Custom enterprise capacity and dedicated account management.",
        "features": ["Unlimited Servers", "Custom Quotas", "Dedicated Account Manager", "24/7 Phone SLA"],
    },
]

ADMIN_EMAIL = "admin@billwise.com"

STAFF_EMAIL = "staff@billwise.com"

CUSTOMER_EMAIL = "customer@billwise.com"


def portal_hash(email: str) -> str:
    password = settings.portal_passwords[email]
    if password and len(password) < 16:
        raise ValueError("Use at least 16 characters per local portal password.")
    return hash_password(password or secrets.token_urlsafe(32))


async def seed() -> None:
    if settings.app_env.lower() == "production" and not settings.public_demo:
        raise RuntimeError("Demo seeding is disabled for normal production.")
    if settings.public_demo and engine.url.database != "billwise_demo":
        raise RuntimeError("Public demo requires an isolated billwise_demo database.")
    async with SessionLocal() as session:
        plans = PlanRepository(session)
        users = UserRepository(session)

        # 0. Seed Default Product & Tax & Coupon
        product = (
            await session.execute(select(Product).where(Product.code == "billwise-cloud"))
        ).scalar_one_or_none()
        if product is None:
            product = Product(
                code="billwise-cloud",
                name="BillWise Cloud Platform",
                description="Managed cloud compute, load balancing, and automated billing.",
            )
            session.add(product)
            await session.flush()

        tax = (
            await session.execute(
                select(TaxConfiguration).where(TaxConfiguration.name == "GST 18%")
            )
        ).scalar_one_or_none()
        if tax is None:
            session.add(
                TaxConfiguration(
                    name="GST 18%",
                    rate_percent=Decimal("18.00"),
                    is_default=True,
                    is_active=True,
                )
            )

        coupon = (
            await session.execute(select(Coupon).where(Coupon.code == "WELCOME20"))
        ).scalar_one_or_none()
        if coupon is None:
            session.add(
                Coupon(
                    code="WELCOME20",
                    description="20% off your first billing cycle",
                    discount_kind=DiscountKind.PERCENT,
                    discount_value=Decimal("20.00"),
                    max_uses=100,
                    is_active=True,
                )
            )

        # 1. Seed Plans
        for data in PLANS:
            existing_plan = await plans.get_by_code(data["code"])
            if existing_plan is None:
                await plans.add(
                    Plan(
                        product_id=product.id,
                        billing_interval=BillingInterval.MONTHLY,
                        **data,
                    )
                )
            else:
                if existing_plan.product_id is None:
                    existing_plan.product_id = product.id
                if existing_plan.description is None:
                    existing_plan.description = data["description"]
                if existing_plan.features is None:
                    existing_plan.features = data["features"]

        # 2. Seed Admin User
        admin_user = await users.get_by_email(ADMIN_EMAIL)
        if admin_user is None:
            await users.add(
                User(email=ADMIN_EMAIL, hashed_password=portal_hash(ADMIN_EMAIL), role=UserRole.ADMIN)
            )

        # 2b. Seed Staff User
        staff_user = await users.get_by_email(STAFF_EMAIL)
        if staff_user is None:
            await users.add(
                User(email=STAFF_EMAIL, hashed_password=portal_hash(STAFF_EMAIL), role=UserRole.STAFF)
            )

        # 3. Seed Customer User & Profile
        customer_user = await users.get_by_email(CUSTOMER_EMAIL)
        if customer_user is None:
            customer_user = await users.add(
                User(email=CUSTOMER_EMAIL, hashed_password=portal_hash(CUSTOMER_EMAIL), role=UserRole.CUSTOMER)
            )

        customer = await users.get_customer_by_user_id(customer_user.id)
        if customer is None:
            customer = await users.add_customer(
                Customer(
                    user_id=customer_user.id,
                    name="Demo Customer",
                    company_name="Acme Cloud Pvt Ltd",
                    billing_address="Bengaluru, Karnataka, India",
                )
            )

        # 4. Ensure Demo Customer has an active Starter subscription + initial invoice
        existing_sub_res = await session.execute(
            select(Subscription).where(Subscription.customer_id == customer.id)
        )
        if existing_sub_res.scalars().first() is None:
            starter_plan = await plans.get_by_code("starter")
            if starter_plan:
                now = datetime.now(timezone.utc)
                sub = Subscription(
                    customer_id=customer.id,
                    plan_id=starter_plan.id,
                    agreed_price_minor=starter_plan.price_minor,
                    status=SubscriptionStatus.ACTIVE,
                    current_period_start=now,
                    current_period_end=now + timedelta(days=30),
                )
                session.add(sub)
                await session.flush()

                tax_minor = compute_tax_minor(starter_plan.price_minor, Decimal("18.00"))
                total_minor = starter_plan.price_minor + tax_minor
                inv_number = await InvoiceRepository(session).generate_invoice_number()
                inv = Invoice(
                    number=inv_number,
                    customer_id=customer.id,
                    subscription_id=sub.id,
                    invoice_type="subscription",
                    status=InvoiceStatus.OPEN,
                    currency="INR",
                    subtotal_minor=starter_plan.price_minor,
                    tax_minor=tax_minor,
                    total_minor=total_minor,
                    issued_at=now,
                    due_at=now,
                )
                session.add(inv)
                await session.flush()
                session.add(
                    InvoiceLineItem(
                        invoice_id=inv.id,
                        kind=LineItemKind.BASE_FEE,
                        description=f"{starter_plan.name} Plan (monthly)",
                        amount_minor=starter_plan.price_minor,
                    )
                )
                await LedgerService(session).record(
                    customer_id=customer.id,
                    invoice_id=inv.id,
                    entry_type=LedgerEntryType.INVOICE_CREATED,
                    amount_minor=total_minor,
                    currency="INR",
                    reference_id=f"invoice:{inv.id}",
                    description=f"Seeded initial invoice {inv.number}",
                )

        await session.commit()
    await engine.dispose()
    print("Seed complete: 1 product, 5 plans, GST 18%, WELCOME20 coupon, admin, staff, and customer.")


if __name__ == "__main__":
    asyncio.run(seed())
