"""Sanitized demo dataset seed script with strictly fictional customer details.

Intended for an isolated public demo database (proposed name: billwise_demo).
Does NOT delete existing records or modify development/production data.

Run from backend/:
    python -m scripts.seed_demo_sanitized
"""

import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.database import SessionLocal, engine
from app.core.security import hash_password
from app.models import (
    CloudServer,
    Customer,
    Invoice,
    InvoiceLineItem,
    LedgerEntry,
    Notification,
    Payment,
    Refund,
    Subscription,
    User,
)
from app.models.enums import (
    InvoiceStatus,
    LedgerEntryType,
    LineItemKind,
    NotificationStatus,
    PaymentStatus,
    RefundStatus,
    SubscriptionStatus,
    UserRole,
)
from app.repositories.plan_repository import PlanRepository
from app.repositories.user_repository import UserRepository
from app.services.pdf_service import build_invoice_billing_snapshot
from scripts.seed import seed as seed_base_catalog

FICTIONAL_CUSTOMERS = [
    {
        "name": "Aarav Mehta",
        "email": "aarav.mehta@kaveri-cloud.example",
        "company_name": "Kaveri Cloud Systems",
        "plan_code": "pro",
        "status": SubscriptionStatus.ACTIVE,
        "invoice_scenario": "paid",
    },
    {
        "name": "Diya Nair",
        "email": "diya.nair@deccan-ops.example",
        "company_name": "Deccan Ops Pvt Ltd",
        "plan_code": "starter",
        "status": SubscriptionStatus.ACTIVE,
        "invoice_scenario": "partial",
    },
    {
        "name": "Rohan Kulkarni",
        "email": "rohan.kulkarni@sahyadri-labs.example",
        "company_name": "Sahyadri Analytics",
        "plan_code": "business",
        "status": SubscriptionStatus.PAST_DUE,
        "invoice_scenario": "open",
    },
    {
        "name": "Meera Iyer",
        "email": "meera.iyer@nilgiri-tech.example",
        "company_name": "Nilgiri Tech Solutions",
        "plan_code": "pro",
        "status": SubscriptionStatus.CANCELLED,
        "invoice_scenario": "refunded",
    },
]


async def seed_sanitized_demo() -> None:
    await seed_base_catalog()

    async with SessionLocal() as session:
        users = UserRepository(session)
        plans = PlanRepository(session)
        now = datetime.now(timezone.utc)

        for idx, entry in enumerate(FICTIONAL_CUSTOMERS, start=1):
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
            sub = (
                await session.execute(
                    select(Subscription).where(Subscription.customer_id == customer.id)
                )
            ).scalar_one_or_none()
            if plan is not None and sub is None:
                sub = Subscription(
                    customer_id=customer.id,
                    plan_id=plan.id,
                    agreed_price_minor=plan.price_minor,
                    status=entry["status"],
                    current_period_start=now - timedelta(days=10),
                    current_period_end=now + timedelta(days=20),
                    cancelled_at=now - timedelta(days=2) if entry["status"] == SubscriptionStatus.CANCELLED else None,
                )
                session.add(sub)
                await session.flush()

            inv_number = f"INV-DEMO-2026-000{idx:02d}"
            existing_inv = (
                await session.execute(select(Invoice).where(Invoice.number == inv_number))
            ).scalar_one_or_none()

            if existing_inv is None and plan is not None:
                subtotal = plan.price_minor
                tax = int(round(subtotal * 0.18))
                total = subtotal + tax
                scenario = entry["invoice_scenario"]
                paid_minor = total if scenario in ("paid", "refunded") else (total // 2 if scenario == "partial" else 0)
                inv_status = (
                    InvoiceStatus.PAID
                    if scenario in ("paid", "refunded")
                    else (InvoiceStatus.PARTIALLY_PAID if scenario == "partial" else InvoiceStatus.OPEN)
                )

                inv = Invoice(
                    number=inv_number,
                    customer_id=customer.id,
                    subscription_id=sub.id if sub else None,
                    invoice_type="subscription",
                    status=inv_status,
                    currency=plan.currency,
                    subtotal_minor=subtotal,
                    discount_minor=0,
                    tax_minor=tax,
                    total_minor=total,
                    paid_minor=paid_minor,
                    billing_snapshot=build_invoice_billing_snapshot(
                        customer_name=customer.name,
                        customer_email=user.email,
                        customer_company=customer.company_name,
                        customer_address=customer.billing_address,
                        customer_gstin=customer.gstin,
                    ),
                    issued_at=now - timedelta(days=10),
                    due_at=now + timedelta(days=5),
                    paid_at=now - timedelta(days=9) if paid_minor == total else None,
                )
                session.add(inv)
                await session.flush()
                session.add(
                    InvoiceLineItem(
                        invoice_id=inv.id,
                        kind=LineItemKind.BASE_FEE,
                        description=f"{plan.name} Plan ({plan.billing_interval.value})",
                        amount_minor=subtotal,
                    )
                )
                session.add(
                    LedgerEntry(
                        customer_id=customer.id,
                        invoice_id=inv.id,
                        entry_type=LedgerEntryType.INVOICE_CREATED,
                        amount_minor=total,
                        currency=plan.currency,
                        reference_id=f"demo:inv:{inv.id}",
                        description=f"Demo invoice {inv.number}",
                    )
                )

                if paid_minor > 0:
                    pay = Payment(
                        invoice_id=inv.id,
                        amount_minor=paid_minor,
                        currency=plan.currency,
                        status=PaymentStatus.REFUNDED if scenario == "refunded" else PaymentStatus.SUCCEEDED,
                        gateway="fake",
                        gateway_order_id=f"order_demo_{idx:03d}",
                        gateway_payment_id=f"pay_demo_{idx:03d}",
                    )
                    session.add(pay)
                    await session.flush()
                    session.add(
                        LedgerEntry(
                            customer_id=customer.id,
                            invoice_id=inv.id,
                            entry_type=LedgerEntryType.PAYMENT_SUCCESS,
                            amount_minor=paid_minor,
                            currency=plan.currency,
                            reference_id=f"demo:pay:{pay.id}",
                            description=f"Demo payment for {inv.number}",
                        )
                    )
                    if scenario == "refunded":
                        refund_amt = total // 2
                        ref = Refund(
                            payment_id=pay.id,
                            invoice_id=inv.id,
                            amount_minor=refund_amt,
                            currency=plan.currency,
                            status=RefundStatus.SUCCEEDED,
                            reason="Demo partial refund",
                        )
                        session.add(ref)
                        session.add(
                            LedgerEntry(
                                customer_id=customer.id,
                                invoice_id=inv.id,
                                entry_type=LedgerEntryType.REFUND,
                                amount_minor=-refund_amt,
                                currency=plan.currency,
                                reference_id=f"demo:refund:{pay.id}",
                                description=f"Demo refund for {inv.number}",
                            )
                        )

            if idx == 1:
                existing_server = (
                    await session.execute(
                        select(CloudServer).where(CloudServer.customer_id == customer.id)
                    )
                ).scalar_one_or_none()
                if existing_server is None:
                    session.add(
                        CloudServer(
                            customer_id=customer.id,
                            name="kaveri-prod-node-01",
                            region="ap-south-1",
                            vcpus=2,
                            ram_gb=4,
                            status="RUNNING",
                        )
                    )

            existing_notif = (
                await session.execute(
                    select(Notification).where(Notification.recipient_email == entry["email"])
                )
            ).scalar_one_or_none()
            if existing_notif is None:
                session.add(
                    Notification(
                        recipient_email=entry["email"],
                        subject=f"Invoice {inv_number} Summary",
                        event_type="invoice.generated",
                        status=NotificationStatus.MOCKED,
                        details={"invoice_number": inv_number},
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
