from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import MagicMock, patch
import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.billing_math import calculate_proration
from app.core.database import SessionLocal
from app.jobs.tasks import _deliver_notification
from app.main import app
from app.models import Invoice, InvoiceLineItem, Notification
from app.models.enums import (
    BillingInterval,
    DiscountKind,
    InvoiceStatus,
    LineItemKind,
    NotificationStatus,
    SubscriptionStatus as S,
)
from app.repositories.user_repository import UserRepository
from app.services.catalog_service import compute_discount_minor, compute_tax_minor
from app.services.email_templates import render_email_template
from app.services.pdf_service import PDFInvoiceGenerator
from app.services.subscription_service import SubscriptionService, next_period_end
from app.services.subscription_state_machine import assert_transition, can_transition


def test_paused_and_expired_transitions():
    assert can_transition(S.ACTIVE, S.PAUSED)
    assert can_transition(S.PAUSED, S.ACTIVE)
    assert can_transition(S.PAUSED, S.CANCELLED)
    assert can_transition(S.ACTIVE, S.EXPIRED)
    assert not can_transition(S.EXPIRED, S.ACTIVE)
    assert_transition(S.ACTIVE, S.PAUSED)


def test_decimal_tax_and_discount_calculations():
    assert compute_tax_minor(10000, Decimal("18.00")) == 1800
    assert compute_tax_minor(49900, Decimal("18.00")) == 8982
    assert compute_discount_minor(10000, DiscountKind.PERCENT, Decimal("20.00")) == 2000
    assert compute_discount_minor(10000, DiscountKind.FIXED, Decimal("15000.00")) == 10000


@pytest.mark.anyio
async def test_staff_and_customer_rbac_and_billing_lifecycle(portal_passwords):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Login as Staff
        staff_login = await client.post(
            "/api/auth/login",
            json={"email": "staff@billwise.com", "password": portal_passwords["staff"]},
        )
        assert staff_login.status_code == 200
        staff_headers = {"Authorization": f"Bearer {staff_login.json()['access_token']}"}

        # Staff can list customers, but cannot access admin-only staff management
        cust_res = await client.get("/api/customers", headers=staff_headers)
        assert cust_res.status_code == 200
        admin_staff_res = await client.get("/api/admin/staff", headers=staff_headers)
        assert admin_staff_res.status_code == 403

        # 2. Login as Customer -> cannot access /api/customers
        cust_login = await client.post(
            "/api/auth/login",
            json={"email": "customer@billwise.com", "password": portal_passwords["customer"]},
        )
        assert cust_login.status_code == 200
        cust_headers = {"Authorization": f"Bearer {cust_login.json()['access_token']}"}
        forbidden_res = await client.get("/api/customers", headers=cust_headers)
        assert forbidden_res.status_code == 403

        # 3. Staff creates a one-time invoice for Demo Customer and records partial + final payments idempotently
        customers = cust_res.json()
        assert len(customers) >= 1
        customer_id = customers[0]["id"]

        inv_res = await client.post(
            "/api/invoices/one-time",
            headers=staff_headers,
            json={
                "customer_id": customer_id,
                "items": [{"description": "Custom Onboarding", "amount_minor": 10000}],
                "coupon_code": "WELCOME20",
            },
        )
        assert inv_res.status_code == 201
        inv = inv_res.json()
        assert inv["discount_minor"] == 2000
        assert inv["subtotal_minor"] == 10000
        assert inv["tax_minor"] == 1440  # 18% of 8000
        assert inv["total_minor"] == 9440
        assert inv["outstanding_minor"] == 9440

        idem_key = f"test-partial-{uuid.uuid4().hex}"
        p1 = await client.post(
            f"/api/invoices/{inv['id']}/record-payment",
            headers={**staff_headers, "Idempotency-Key": idem_key},
            json={"amount_minor": 5000, "outcome": "succeeded", "gateway": "manual"},
        )
        assert p1.status_code == 200

        # Idempotent replay returns same payment ID without double-charging
        p1_replay = await client.post(
            f"/api/invoices/{inv['id']}/record-payment",
            headers={**staff_headers, "Idempotency-Key": idem_key},
            json={"amount_minor": 5000, "outcome": "succeeded", "gateway": "manual"},
        )
        assert p1_replay.status_code == 200
        assert p1_replay.json()["id"] == p1.json()["id"]

        # Overpayment rejected
        overpay = await client.post(
            f"/api/invoices/{inv['id']}/record-payment",
            headers={**staff_headers, "Idempotency-Key": f"over-{uuid.uuid4().hex}"},
            json={"amount_minor": 99999, "outcome": "succeeded"},
        )
        assert overpay.status_code == 400

        # Remaining payment settles invoice
        p2 = await client.post(
            f"/api/invoices/{inv['id']}/record-payment",
            headers={**staff_headers, "Idempotency-Key": f"rem-{uuid.uuid4().hex}"},
            json={"amount_minor": 4440, "outcome": "succeeded"},
        )
        assert p2.status_code == 200

        inv_after = (await client.get(f"/api/invoices/{inv['id']}", headers=staff_headers)).json()
        assert inv_after["status"] == "paid"
        assert inv_after["outstanding_minor"] == 0

        # Refund works and updates ledger
        refund_res = await client.post(
            f"/api/payments/{p2.json()['id']}/refund",
            headers=staff_headers,
            json={"amount_minor": 4440, "reason": "Test partial refund"},
        )
        assert refund_res.status_code == 200
        assert refund_res.json()["amount_minor"] == 4440
        partial = (await client.get(f"/api/invoices/{inv['id']}", headers=staff_headers)).json()
        assert partial["status"] == "partially_paid" and partial["outstanding_minor"] == 4440
        remaining = await client.post(
            f"/api/payments/{p1.json()['id']}/refund", headers=staff_headers,
            json={"amount_minor": 5000, "reason": "Complete reversal"},
        )
        assert remaining.status_code == 200
        reopened = (await client.get(f"/api/invoices/{inv['id']}", headers=staff_headers)).json()
        assert reopened["status"] == "open" and reopened["paid_minor"] == 0
        assert reopened["outstanding_minor"] == inv["total_minor"]
        assert reopened["paid_at"] is None


def test_proration_downgrade_and_yearly_period_math():
    start = datetime(2026, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
    end = start + timedelta(days=30)
    change = start + timedelta(days=10)

    # Downgrade from Pro (300,000) to Starter (100,000) -> net negative credit
    res = calculate_proration(
        old_plan_name="Pro",
        old_plan_price_minor=300000,
        new_plan_name="Starter",
        new_plan_price_minor=100000,
        period_start=start,
        period_end=end,
        change_at=change,
    )
    assert res.unused_credit_minor == 200000
    assert res.remaining_charge_minor == 66667
    assert res.net_amount_due_minor < 0

    yearly_end = next_period_end(start, BillingInterval.YEARLY)
    assert yearly_end == datetime(2027, 1, 1, 0, 0, 0, tzinfo=timezone.utc)


def test_pdf_supports_partial_paid_and_coupon_invoices():
    inv = Invoice(
        number="INV-2026-888888",
        status=InvoiceStatus.PARTIALLY_PAID,
        currency="INR",
        subtotal_minor=100000,
        discount_minor=20000,
        tax_rate_percent=Decimal("18.00"),
        tax_minor=14400,
        total_minor=94400,
        paid_minor=50000,
        coupon_code="WELCOME20",
        issued_at=datetime.now(timezone.utc),
        due_at=datetime.now(timezone.utc) + timedelta(days=7),
    )
    inv.line_items = [
        InvoiceLineItem(kind=LineItemKind.BASE_FEE, description="Pro Plan", amount_minor=100000),
        InvoiceLineItem(kind=LineItemKind.DISCOUNT, description="Coupon WELCOME20", amount_minor=-20000),
    ]
    pdf_bytes = PDFInvoiceGenerator.generate(
        invoice=inv,
        customer_name="Rahul Sharma",
        customer_email="rahul@example.com",
        customer_company="Rahul Tech Pvt Ltd",
        customer_address="Bengaluru, India",
        customer_gstin="29ABCDE9999F1Z1",
    )
    assert pdf_bytes.startswith(b"%PDF")
    assert len(pdf_bytes) > 1000


def test_all_seven_email_templates_render():
    events = [
        ("user.registered", "Welcome!", {"name": "Rahul"}),
        ("invoice.created", "New Invoice", {"invoice_number": "INV-1", "total_minor": 118000}),
        ("payment.succeeded", "Paid", {"invoice_number": "INV-1", "amount_minor": 118000}),
        ("payment.failed", "Failed", {"invoice_number": "INV-1", "failure_reason": "Declined"}),
        ("subscription.renewed", "Renewed", {"plan_name": "Pro", "invoice_number": "INV-2", "total_minor": 176882}),
        ("subscription.cancelled", "Cancelled", {"plan_name": "Pro"}),
        ("dunning.retry", "Retry", {"invoice_number": "INV-1", "attempt": 1, "outcome": "recovered"}),
    ]
    for ev, subj, details in events:
        out_subj, text_body, html_body = render_email_template(ev, subj, details)
        assert out_subj == subj
        assert len(text_body) > 20
        assert "<html" in html_body


@pytest.mark.anyio
async def test_dynamic_plan_visibility_and_proration_tax_and_smtp(portal_passwords):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Admin creates a brand new plan
        admin_login = await client.post(
            "/api/auth/login",
            json={"email": "admin@billwise.com", "password": portal_passwords["admin"]},
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        unique_code = f"scale_{uuid.uuid4().hex[:6]}"
        create_res = await client.post(
            "/api/catalog/plans",
            headers=admin_headers,
            json={
                "code": unique_code,
                "name": "Scale Plan",
                "description": "Dynamic admin plan",
                "price_minor": 299900,
                "billing_interval": "yearly",
            },
        )
        assert create_res.status_code == 201
        plan_id = create_res.json()["id"]

        # 2. Customer catalog immediately includes the new plan
        cat_res = await client.get("/api/catalog/plans")
        assert cat_res.status_code == 200
        codes = [p["code"] for p in cat_res.json()]
        assert unique_code in codes

        # 3. Archiving hides it from customer catalog; restoring brings it back
        arch_res = await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={"is_archived": True},
        )
        assert arch_res.status_code == 200
        cat_after_arch = await client.get("/api/catalog/plans")
        assert unique_code not in [p["code"] for p in cat_after_arch.json()]

        await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={"is_archived": False},
        )

        # 4. Mid-cycle upgrade generates proration invoice WITH 18% GST
        async with SessionLocal() as session:
            users = UserRepository(session)
            cust_user = await users.get_by_email("customer@billwise.com")
            customer = await users.get_customer_by_user_id(cust_user.id)
            svc = SubscriptionService(session)
            sub = await svc.create_subscription(customer.id, "starter")
            if sub.status == S.TRIALING:
                sub, _ = await svc.renew_subscription(sub.id, effective_at=sub.current_period_end)
            _, proration_inv = await svc.change_plan(
                sub.id,
                "pro",
                effective_at=sub.current_period_start + timedelta(days=10),
            )
            assert proration_inv is not None
            assert proration_inv.tax_minor > 0
            assert proration_inv.total_minor == proration_inv.subtotal_minor + proration_inv.tax_minor

        # 5. SMTP delivery updates Notification to SENT and is idempotent on retry
        async with SessionLocal() as session:
            notif = Notification(
                recipient_email="rahul@example.com",
                subject="Test Email",
                event_type="invoice.created",
                status=NotificationStatus.PENDING,
                details={"invoice_number": "INV-TEST", "total_minor": 10000},
            )
            session.add(notif)
            await session.commit()
            notif_id = str(notif.id)

        with patch("app.jobs.tasks.settings.smtp_host", "smtp.test.local"), patch(
            "app.services.notification_service.smtplib.SMTP"
        ) as mock_smtp:
            mock_server = MagicMock()
            mock_smtp.return_value.__enter__.return_value = mock_server
            res1 = await _deliver_notification(
                notif_id, "rahul@example.com", "Test Email", "invoice.created", {}
            )
            assert res1 == "sent"
            assert mock_server.send_message.call_count == 1

            # Retry must NOT send duplicate email
            res2 = await _deliver_notification(
                notif_id, "rahul@example.com", "Test Email", "invoice.created", {}
            )
            assert res2 == "already_sent"
            assert mock_server.send_message.call_count == 1

