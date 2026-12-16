import hashlib
import hmac
import uuid
from unittest.mock import MagicMock

import pytest
from sqlalchemy import select

from app.core.config import Settings, settings
from app.core.database import SessionLocal
from app.core.payment_gateway import RazorpayGateway
from app.core.security import hash_password
from app.models import Customer, Invoice, LedgerEntry, Payment, User
from app.models.enums import InvoiceStatus, LedgerEntryType, NotificationStatus, PaymentStatus, UserRole
from app.models.system import AuditLog
from app.services.notification_service import NotificationService
from app.services.pdf_service import PDFInvoiceGenerator, build_invoice_billing_snapshot
from scripts.reconcile_invoices import reconcile_paid_invoices


@pytest.mark.anyio
async def test_invoice_billing_snapshot_immutable_on_profile_update():
    async with SessionLocal() as session:
        user = User(
            email=f"snap-{uuid.uuid4().hex[:8]}@example.com",
            hashed_password=hash_password("TestPass123!"),
            role=UserRole.CUSTOMER,
            is_active=True,
        )
        session.add(user)
        await session.flush()

        customer = Customer(
            user_id=user.id,
            name="Initial Buyer",
            company_name="Initial Corp Pvt Ltd",
            billing_address="100 First Street, Bengaluru",
            gstin="29AAAAA0000A1Z5",
        )
        session.add(customer)
        await session.flush()

        snap = build_invoice_billing_snapshot(
            customer_name=customer.name,
            customer_email=user.email,
            customer_company=customer.company_name,
            customer_address=customer.billing_address,
            customer_gstin=customer.gstin,
        )
        inv = Invoice(
            number=f"INV-SNAP-{uuid.uuid4().hex[:8].upper()}",
            customer_id=customer.id,
            status=InvoiceStatus.PAID,
            currency="INR",
            subtotal_minor=100000,
            tax_minor=18000,
            total_minor=118000,
            paid_minor=118000,
            billing_snapshot=snap,
        )
        session.add(inv)
        await session.flush()
        await session.refresh(inv, ["line_items"])

        # Mutate customer profile after invoice issuance
        customer.name = "Renamed Buyer"
        customer.company_name = "Renamed Holdings Ltd"
        customer.billing_address = "999 New Avenue, Mumbai"
        customer.gstin = "27BBBBB1111B1Z6"
        await session.flush()

        assert inv.billing_snapshot["customer_company"] == "Initial Corp Pvt Ltd"
        assert inv.billing_snapshot["customer_address"] == "100 First Street, Bengaluru"
        assert inv.billing_snapshot["customer_gstin"] == "29AAAAA0000A1Z5"

        pdf_bytes = PDFInvoiceGenerator.generate(
            invoice=inv,
            customer_name=inv.billing_snapshot["customer_name"],
            customer_email=inv.billing_snapshot["customer_email"],
            customer_company=inv.billing_snapshot["customer_company"],
            customer_address=inv.billing_snapshot["customer_address"],
            customer_gstin=inv.billing_snapshot["customer_gstin"],
            seller_name=inv.billing_snapshot["seller_name"],
            seller_address=inv.billing_snapshot["seller_address"],
            seller_gstin=inv.billing_snapshot["seller_gstin"],
            seller_support_email=inv.billing_snapshot["seller_support_email"],
        )
        assert pdf_bytes.startswith(b"%PDF")

        # Legacy invoice without snapshot still generates PDF cleanly via fallback
        legacy_inv = Invoice(
            number=f"INV-LEG-{uuid.uuid4().hex[:8].upper()}",
            customer_id=customer.id,
            status=InvoiceStatus.OPEN,
            currency="INR",
            subtotal_minor=50000,
            tax_minor=9000,
            total_minor=59000,
            paid_minor=0,
            billing_snapshot=None,
        )
        session.add(legacy_inv)
        await session.flush()
        await session.refresh(legacy_inv, ["line_items"])
        legacy_pdf = PDFInvoiceGenerator.generate(
            invoice=legacy_inv,
            customer_name=customer.name,
            customer_email=user.email,
            customer_company=customer.company_name,
            customer_address=customer.billing_address,
            customer_gstin=customer.gstin,
        )
        assert legacy_pdf.startswith(b"%PDF")
        await session.rollback()


@pytest.mark.anyio
async def test_reconcile_invoices_idempotent():
    async with SessionLocal() as session:
        user = User(
            email=f"recon-{uuid.uuid4().hex[:8]}@example.com",
            hashed_password=hash_password("TestPass123!"),
            role=UserRole.CUSTOMER,
            is_active=True,
        )
        session.add(user)
        await session.flush()

        customer = Customer(user_id=user.id, name="Recon Customer")
        session.add(customer)
        await session.flush()

        inv = Invoice(
            number=f"INV-RECON-{uuid.uuid4().hex[:8].upper()}",
            customer_id=customer.id,
            status=InvoiceStatus.PAID,
            currency="INR",
            subtotal_minor=100000,
            tax_minor=18000,
            total_minor=118000,
            paid_minor=0,
        )
        session.add(inv)
        await session.flush()
        await session.refresh(inv, ["line_items"])

        session.add(
            Payment(
                invoice_id=inv.id,
                amount_minor=118000,
                currency="INR",
                status=PaymentStatus.SUCCEEDED,
                gateway="fake",
            )
        )
        await session.commit()

        # First run: fixes paid_minor and inserts missing PAYMENT_SUCCESS ledger + AuditLog
        first = await reconcile_paid_invoices(session, apply=True)
        first_rec = next(r for r in first["records"] if r["invoice_id"] == str(inv.id))
        assert first_rec["applied"] is True
        assert first_rec["after_paid_minor"] == 118000
        assert first_rec["ledger_inserted"] is True

        # Second run: idempotent, 0 changes
        second = await reconcile_paid_invoices(session, apply=True)
        assert all(r["invoice_id"] != str(inv.id) for r in second["records"])

        ledgers = (
            await session.execute(
                select(LedgerEntry).where(
                    LedgerEntry.invoice_id == inv.id,
                    LedgerEntry.entry_type == LedgerEntryType.PAYMENT_SUCCESS,
                )
            )
        ).scalars().all()
        assert len(ledgers) == 1

        audits = (
            await session.execute(
                select(AuditLog).where(
                    AuditLog.entity_id == str(inv.id),
                    AuditLog.action == "invoice.reconciled",
                )
            )
        ).scalars().all()
        assert len(audits) == 1


def test_production_config_enforces_jwt_even_in_fake_gateway_mode():
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            app_env="production",
            fake_gateway_mode=True,
            jwt_secret_key="billwise-dev-super-secret-key-change-in-production-min32chars",
            database_url="postgresql+asyncpg://u:p@db.example:5432/billwise",
        )

    with pytest.raises(ValueError, match="DATABASE_URL"):
        Settings(
            app_env="production",
            fake_gateway_mode=True,
            jwt_secret_key="x" * 40,
            database_url="postgresql+asyncpg://billwise:billwise@localhost:5432/billwise",
        )

    ok = Settings(
        app_env="production",
        fake_gateway_mode=True,
        jwt_secret_key="x" * 40,
        database_url="postgresql+asyncpg://u:p@db.example:5432/billwise",
    )
    assert ok.fake_gateway_mode is True


@pytest.mark.anyio
async def test_razorpay_gateway_contract_and_signature(monkeypatch):
    gw = RazorpayGateway()
    mock_order = MagicMock(return_value={"id": "order_rzp_test_123", "amount": 50000, "currency": "INR", "status": "created"})
    monkeypatch.setattr(gw.client.order, "create", mock_order)

    res = await gw.create_order(amount_minor=50000, currency="INR", receipt="INV-2026-000001")
    assert res["id"] == "order_rzp_test_123"
    mock_order.assert_called_once_with(
        data={
            "amount": 50000,
            "currency": "INR",
            "receipt": "INV-2026-000001",
            "payment_capture": 1,
        }
    )

    body = b'{"event":"payment.captured"}'
    sig = hmac.new(settings.razorpay_webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    assert gw.verify_webhook_signature(body, sig) is True
    assert gw.verify_webhook_signature(body, "invalid-sig") is False


@pytest.mark.anyio
async def test_demo_mode_blocks_external_smtp_dispatch(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "smtp_host", "smtp.external.example")

    async with SessionLocal() as session:
        notif = await NotificationService(session).log_and_dispatch(
            recipient_email="arbitrary@example.com",
            subject="Demo Test",
            event_type="invoice.generated",
        )
        assert notif.status == NotificationStatus.MOCKED
        await session.rollback()


@pytest.mark.anyio
async def test_mid_cycle_downgrade_records_credit_adjustment():
    from datetime import datetime, timedelta, timezone
    from app.models import Plan, Product, Subscription
    from app.models.enums import BillingInterval, SubscriptionStatus
    from app.services.subscription_service import SubscriptionService

    async with SessionLocal() as session:
        user = User(
            email=f"down-{uuid.uuid4().hex[:8]}@example.com",
            hashed_password=hash_password("TestPass123!"),
            role=UserRole.CUSTOMER,
            is_active=True,
        )
        session.add(user)
        await session.flush()

        customer = Customer(user_id=user.id, name="Downgrade Tester")
        session.add(customer)
        await session.flush()

        product = Product(
            code=f"prod-{uuid.uuid4().hex[:6]}",
            name=f"Prod-{uuid.uuid4().hex[:6]}",
            is_active=True,
        )
        session.add(product)
        await session.flush()

        high_plan = Plan(
            product_id=product.id,
            code=f"high-{uuid.uuid4().hex[:6]}",
            name="Enterprise Test",
            price_minor=1499900,
            currency="INR",
            billing_interval=BillingInterval.MONTHLY,
            is_active=True,
        )
        low_plan = Plan(
            product_id=product.id,
            code=f"low-{uuid.uuid4().hex[:6]}",
            name="Business Test",
            price_minor=499900,
            currency="INR",
            billing_interval=BillingInterval.MONTHLY,
            is_active=True,
        )
        session.add_all([high_plan, low_plan])
        await session.flush()

        now = datetime.now(timezone.utc)
        sub = Subscription(
            customer_id=customer.id,
            plan_id=high_plan.id,
            status=SubscriptionStatus.ACTIVE,
            current_period_start=now - timedelta(days=10),
            current_period_end=now + timedelta(days=20),
        )
        session.add(sub)
        await session.commit()

        updated_sub, inv = await SubscriptionService(session).change_plan(
            sub.id, low_plan.code, effective_at=now, actor_user_id=user.id
        )
        assert updated_sub.plan_id == low_plan.id
        assert inv is not None
        assert inv.total_minor == 0
        assert inv.status == InvoiceStatus.PAID

        credit_entries = (
            await session.execute(
                select(LedgerEntry).where(
                    LedgerEntry.invoice_id == inv.id,
                    LedgerEntry.entry_type == LedgerEntryType.CREDIT_ADJUSTMENT,
                )
            )
        ).scalars().all()
        assert len(credit_entries) == 1
        assert credit_entries[0].amount_minor < 0
