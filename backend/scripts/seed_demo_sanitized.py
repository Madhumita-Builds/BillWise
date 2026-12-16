"""Sanitized demo dataset seed script with strictly fictional customer details.

Intended for an isolated public demo database (billwise_demo).
Does NOT delete existing records or modify development/production data.

Run from backend/:
    python -m scripts.seed_demo_sanitized
"""

import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import SessionLocal, engine
from app.core.plan_entitlements import resolve_plan_entitlements
from app.core.security import hash_password
from app.models import (
    AuditLog,
    CloudServer,
    Customer,
    Invoice,
    InvoiceLineItem,
    LedgerEntry,
    Notification,
    Payment,
    Plan,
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
from app.services.catalog_service import compute_tax_minor
from app.services.pdf_service import build_invoice_billing_snapshot
from scripts.seed import seed as seed_base_catalog

FICTIONAL_STAFF = [
    {
        "email": "priya.sharma@billwise-ops.example",
        "role": UserRole.STAFF,
    },
]

# 19 additional fictional customers (+ customer@billwise.com from base seed = 20 total)
FICTIONAL_CUSTOMERS = [
    {"name": "Aarav Mehta", "email": "aarav.mehta@kaveri-cloud.example", "company_name": "Kaveri Cloud Systems", "plan_code": "pro", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("kaveri-prod-01", 4, 8, True)},
    {"name": "Diya Nair", "email": "diya.nair@deccan-ops.example", "company_name": "Deccan Ops Pvt Ltd", "plan_code": "starter", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "partial", "server": ("deccan-app-01", 2, 4, False)},
    {"name": "Rohan Kulkarni", "email": "rohan.kulkarni@sahyadri-labs.example", "company_name": "Sahyadri Analytics", "plan_code": "business", "status": SubscriptionStatus.PAST_DUE, "invoice_scenario": "overdue", "server": ("sahyadri-ml-01", 8, 16, True)},
    {"name": "Meera Iyer", "email": "meera.iyer@nilgiri-tech.example", "company_name": "Nilgiri Tech Solutions", "plan_code": "pro", "status": SubscriptionStatus.CANCELLED, "invoice_scenario": "refunded", "server": None},
    {"name": "Vikramaditya Rao", "email": "vikram.rao@godavari-fin.example", "company_name": "Godavari FinTech", "plan_code": "enterprise", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("godavari-core-01", 16, 32, True)},
    {"name": "Ananya Deshmukh", "email": "ananya.d@vindhya-saas.example", "company_name": "Vindhya SaaS Labs", "plan_code": "pro", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("vindhya-api-01", 4, 8, True)},
    {"name": "Kabir Malhotra", "email": "kabir.m@aravalli-data.example", "company_name": "Aravalli Data Works", "plan_code": "starter", "status": SubscriptionStatus.TRIALING, "invoice_scenario": "none", "server": ("aravalli-dev-01", 1, 2, False)},
    {"name": "Sneha Krishnan", "email": "sneha.k@malabar-retail.example", "company_name": "Malabar Commerce", "plan_code": "business", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("malabar-web-01", 8, 16, True)},
    {"name": "Arjun Chatterjee", "email": "arjun.c@hooghly-ai.example", "company_name": "Hooghly Compute", "plan_code": "pro", "status": SubscriptionStatus.PAST_DUE, "invoice_scenario": "open", "server": None},
    {"name": "Ishita Banerjee", "email": "ishita.b@sundarban-io.example", "company_name": "Sundarban IO", "plan_code": "free", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "none", "server": ("sundarban-sbx-01", 1, 2, False)},
    {"name": "Siddharth Joshi", "email": "siddharth.j@konkan-pay.example", "company_name": "Konkan Payments", "plan_code": "enterprise", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("konkan-ledger-01", 8, 16, True)},
    {"name": "Neha Verma", "email": "neha.verma@yamuna-logistics.example", "company_name": "Yamuna Logistics", "plan_code": "starter", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("yamuna-track-01", 2, 4, False)},
    {"name": "Karan Singhania", "email": "karan.s@satpura-sec.example", "company_name": "Satpura Security", "plan_code": "pro", "status": SubscriptionStatus.TRIALING, "invoice_scenario": "none", "server": None},
    {"name": "Pooja Menon", "email": "pooja.menon@coromandel-dev.example", "company_name": "Coromandel DevTools", "plan_code": "business", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "partial", "server": ("coro-build-01", 4, 8, True)},
    {"name": "Aditya Kapoor", "email": "aditya.k@siwalik-media.example", "company_name": "Siwalik Media", "plan_code": "starter", "status": SubscriptionStatus.CANCELLED, "invoice_scenario": "paid", "server": None},
    {"name": "Riya Sen", "email": "riya.sen@brahmaputra-ed.example", "company_name": "Brahmaputra EdTech", "plan_code": "pro", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "paid", "server": ("brahma-lms-01", 2, 4, False)},
    {"name": "Devansh Patel", "email": "devansh.p@gir-analytics.example", "company_name": "Gir Analytics LLP", "plan_code": "business", "status": SubscriptionStatus.PAST_DUE, "invoice_scenario": "overdue", "server": None},
    {"name": "Tanvi Gokhale", "email": "tanvi.g@panchgani-hr.example", "company_name": "Panchgani HR Cloud", "plan_code": "pro", "status": SubscriptionStatus.TRIALING, "invoice_scenario": "none", "server": None},
    {"name": "Nikhil Subramanian", "email": "nikhil.s@cauvery-infra.example", "company_name": "Cauvery Infra", "plan_code": "free", "status": SubscriptionStatus.ACTIVE, "invoice_scenario": "none", "server": None},
]


async def seed_sanitized_demo() -> None:
    await seed_base_catalog()

    async with SessionLocal() as session:
        users = UserRepository(session)
        plans = PlanRepository(session)
        now = datetime.now(timezone.utc)
        tax_rate = Decimal("18.00")

        # Ensure base demo customer subscription has agreed_price_minor populated
        base_cust_user = await users.get_by_email("customer@billwise.com")
        if base_cust_user:
            base_cust = await users.get_customer_by_user_id(base_cust_user.id)
            if base_cust:
                base_subs = (
                    await session.execute(
                        select(Subscription).where(Subscription.customer_id == base_cust.id)
                    )
                ).scalars().all()
                for s in base_subs:
                    if s.agreed_price_minor is None:
                        pl = await session.get(Plan, s.plan_id)
                        if pl:
                            s.agreed_price_minor = pl.price_minor

        # Ensure 2nd staff account exists
        for staff_entry in FICTIONAL_STAFF:
            existing_staff = await users.get_by_email(staff_entry["email"])
            if existing_staff is None:
                await users.add(
                    User(
                        email=staff_entry["email"],
                        hashed_password=hash_password("demo_staff_only_123!"),
                        role=staff_entry["role"],
                        is_active=True,
                    )
                )

        for idx, entry in enumerate(FICTIONAL_CUSTOMERS, start=1):
            user = await users.get_by_email(entry["email"])
            if user is None:
                user = User(
                    email=entry["email"],
                    hashed_password=hash_password("demo_sandbox_only_123!"),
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
                is_trial = entry["status"] == SubscriptionStatus.TRIALING
                is_past_due = entry["status"] == SubscriptionStatus.PAST_DUE
                sub = Subscription(
                    customer_id=customer.id,
                    plan_id=plan.id,
                    agreed_price_minor=plan.price_minor,
                    status=entry["status"],
                    trial_ends_at=now + timedelta(days=10) if is_trial else None,
                    current_period_start=now - timedelta(days=25 if is_past_due else 10),
                    current_period_end=now + timedelta(days=10 if is_trial else (-2 if is_past_due else 20)),
                    cancelled_at=now - timedelta(days=3) if entry["status"] == SubscriptionStatus.CANCELLED else None,
                )
                session.add(sub)
                await session.flush()

            inv_number = f"INV-DEMO-2026-{idx:06d}"
            scenario = entry["invoice_scenario"]
            existing_inv = (
                await session.execute(select(Invoice).where(Invoice.number == inv_number))
            ).scalar_one_or_none()

            if existing_inv is None and plan is not None and scenario != "none" and plan.price_minor > 0:
                subtotal = plan.price_minor
                tax = compute_tax_minor(subtotal, tax_rate)
                total = subtotal + tax
                if scenario in ("paid", "refunded"):
                    paid_minor = total
                    inv_status = InvoiceStatus.PAID
                elif scenario == "partial":
                    paid_minor = total // 2
                    inv_status = InvoiceStatus.PARTIALLY_PAID
                elif scenario == "overdue":
                    paid_minor = 0
                    inv_status = InvoiceStatus.OVERDUE
                else:
                    paid_minor = 0
                    inv_status = InvoiceStatus.OPEN

                issued_dt = now - timedelta(days=15 if scenario == "overdue" else 10)
                due_dt = now - timedelta(days=3) if scenario == "overdue" else now + timedelta(days=5)

                inv = Invoice(
                    number=inv_number,
                    customer_id=customer.id,
                    subscription_id=sub.id if sub else None,
                    invoice_type="subscription",
                    status=inv_status,
                    currency=plan.currency,
                    subtotal_minor=subtotal,
                    discount_minor=0,
                    tax_rate_percent=tax_rate,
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
                    issued_at=issued_dt,
                    due_at=due_dt,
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
                        ref = Refund(
                            payment_id=pay.id,
                            invoice_id=inv.id,
                            amount_minor=paid_minor,
                            currency=plan.currency,
                            status=RefundStatus.SUCCEEDED,
                            reason="Demo full refund on cancelled subscription",
                        )
                        session.add(ref)
                        session.add(
                            LedgerEntry(
                                customer_id=customer.id,
                                invoice_id=inv.id,
                                entry_type=LedgerEntryType.REFUND,
                                amount_minor=-paid_minor,
                                currency=plan.currency,
                                reference_id=f"demo:refund:{pay.id}",
                                description=f"Demo refund for {inv.number}",
                            )
                        )

            # Seed simulated CloudServer respecting plan entitlements
            if entry["server"] and plan is not None:
                srv_name, srv_vcpus, srv_ram, srv_lb = entry["server"]
                ent = resolve_plan_entitlements(plan)
                if (
                    ent["max_servers"] >= 1
                    and srv_vcpus <= ent["max_vcpus"]
                    and srv_ram <= ent["max_ram_gb"]
                    and (not srv_lb or ent["load_balancer_allowed"])
                ):
                    existing_srv = (
                        await session.execute(
                            select(CloudServer).where(
                                CloudServer.customer_id == customer.id,
                                CloudServer.name == srv_name,
                            )
                        )
                    ).scalar_one_or_none()
                    if existing_srv is None:
                        session.add(
                            CloudServer(
                                customer_id=customer.id,
                                name=srv_name,
                                region="ap-south-1 (Mumbai)",
                                vcpus=srv_vcpus,
                                ram_gb=srv_ram,
                                has_load_balancer=srv_lb,
                                status="THROTTLED" if entry["status"] == SubscriptionStatus.PAST_DUE else "RUNNING",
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
                        subject=f"BillWise Account Summary — {entry['company_name']}",
                        event_type="invoice.generated",
                        status=NotificationStatus.MOCKED,
                        details={"invoice_number": inv_number if scenario != "none" else "N/A"},
                    )
                )

        # Record idempotent audit log for demo seed
        existing_audit = (
            await session.execute(
                select(AuditLog).where(AuditLog.action == "demo.dataset_seeded")
            )
        ).scalar_one_or_none()
        if existing_audit is None:
            session.add(
                AuditLog(
                    actor_user_id=None,
                    action="demo.dataset_seeded",
                    entity_type="system",
                    entity_id="billwise_demo",
                    details={"customers": 20, "plans": 5},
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
