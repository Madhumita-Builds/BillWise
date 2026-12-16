import asyncio
import json
import uuid
import pytest
from sqlalchemy import select

from app.api.admin import _compute_metrics
from app.core.config import Settings, settings
from app.core.database import SessionLocal
from app.core.payment_gateway import compute_hmac_signature
from app.models.enums import InvoiceStatus, LedgerEntryType, PaymentStatus, SubscriptionStatus
from app.models.ledger import LedgerEntry
from app.models.payment import Payment
from app.models.system import AuditLog, Notification
from app.repositories.user_repository import UserRepository
from app.services.dunning_service import DunningService
from app.services.notification_service import NotificationService
from app.services.payment_service import PaymentService
from app.services.subscription_service import SubscriptionService


@pytest.mark.anyio
async def test_dunning_recovery_updates_paid_minor_and_ledger():
    """Successful dunning recovery must settle paid_minor, zero outstanding_minor, and write a ledger entry."""
    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)

        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")
        await sub_service.change_status(sub.id, SubscriptionStatus.PAST_DUE)

        dunning = DunningService(session)
        result = await dunning.execute_dunning_retry(invoice.id, simulate_success=True)

        assert result["status"] == "recovered"
        assert result["recovered_amount_minor"] == invoice.total_minor

        reloaded_inv = await sub_service.invoices.get_by_id(invoice.id)
        assert reloaded_inv.status == InvoiceStatus.PAID
        assert reloaded_inv.paid_minor == reloaded_inv.total_minor
        assert reloaded_inv.outstanding_minor == 0
        assert reloaded_inv.paid_at is not None

        ledger_rows = (
            await session.execute(
                select(LedgerEntry).where(
                    LedgerEntry.invoice_id == invoice.id,
                    LedgerEntry.entry_type == LedgerEntryType.PAYMENT_SUCCESS,
                )
            )
        ).scalars().all()
        assert len(ledger_rows) == 1
        assert ledger_rows[0].amount_minor == invoice.total_minor


@pytest.mark.anyio
async def test_dunning_recovery_on_partially_paid_invoice_settles_remaining_only():
    """Partially paid invoice recovery must only charge and record remaining outstanding_minor."""
    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)
        pay_service = PaymentService(session)

        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")

        partial_amount = invoice.total_minor // 2
        await pay_service.record_payment(
            invoice_id=invoice.id,
            amount_minor=partial_amount,
            outcome="succeeded",
            gateway="manual",
            idempotency_key=f"test_partial_{uuid.uuid4().hex}",
        )
        await sub_service.change_status(sub.id, SubscriptionStatus.PAST_DUE)

        reloaded = await sub_service.invoices.get_by_id(invoice.id)
        assert reloaded.status == InvoiceStatus.PARTIALLY_PAID
        expected_remaining = reloaded.outstanding_minor
        assert expected_remaining > 0

        dunning = DunningService(session)
        result = await dunning.execute_dunning_retry(invoice.id, simulate_success=True)
        assert result["status"] == "recovered"
        assert result["recovered_amount_minor"] == expected_remaining

        final_inv = await sub_service.invoices.get_by_id(invoice.id)
        assert final_inv.status == InvoiceStatus.PAID
        assert final_inv.paid_minor == final_inv.total_minor
        assert final_inv.outstanding_minor == 0

        # Duplicate recovery attempt must be skipped without duplicate payments/ledger
        dup_result = await dunning.execute_dunning_retry(invoice.id, simulate_success=True)
        assert dup_result["status"] == "skipped"


@pytest.mark.anyio
async def test_dunning_failure_sends_failure_notification():
    """Failed dunning retry in grace period must log PAYMENT_FAILURE and a failure notification."""
    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)

        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")
        await sub_service.change_status(sub.id, SubscriptionStatus.PAST_DUE)

        dunning = DunningService(session)
        result = await dunning.execute_dunning_retry(invoice.id, simulate_success=False)
        assert result["status"] == "retry_failed"

        notifs = (
            await session.execute(
                select(Notification).where(
                    Notification.recipient_email == user.email,
                    Notification.subject == f"Payment Retry Failed - {invoice.number}",
                )
            )
        ).scalars().all()
        assert len(notifs) >= 1


@pytest.mark.anyio
async def test_dunning_blocks_simulated_settlement_when_fake_mode_disabled(monkeypatch):
    """Never mark a real payment succeeded without provider confirmation."""
    async with SessionLocal() as session:
        dunning = DunningService(session)
        monkeypatch.setattr(settings, "fake_gateway_mode", False)
        with pytest.raises(ValueError, match="fake_gateway_mode"):
            await dunning.execute_dunning_retry(uuid.uuid4(), simulate_success=True)


@pytest.mark.anyio
async def test_metrics_gross_refunds_and_net_consistency():
    """_compute_metrics must compute net = max(0, gross - refunded) without double-subtracting full refunds."""
    async with SessionLocal() as session:
        metrics = await _compute_metrics(session)
        assert metrics["net_collected_minor"] == max(
            0, metrics["gross_collected_minor"] - metrics["refunded_minor"]
        )
        assert metrics["total_revenue_minor"] == metrics["net_collected_minor"]


@pytest.mark.anyio
async def test_concurrent_payments_cannot_overpay_invoice():
    """Two concurrent full-payment sessions for the same invoice must serialize; only one succeeds."""
    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)
        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")
        invoice_id = invoice.id
        total_minor = invoice.total_minor

    async def attempt_pay(tag: str):
        async with SessionLocal() as s:
            ps = PaymentService(s)
            return await ps.record_payment(
                invoice_id=invoice_id,
                amount_minor=total_minor,
                outcome="succeeded",
                gateway="manual",
                idempotency_key=f"concurrent_{tag}_{uuid.uuid4().hex}",
            )

    results = await asyncio.gather(attempt_pay("a"), attempt_pay("b"), return_exceptions=True)
    successes = [r for r in results if not isinstance(r, Exception)]
    failures = [r for r in results if isinstance(r, Exception)]
    assert len(successes) == 1
    assert len(failures) == 1

    async with SessionLocal() as session:
        reloaded = await SubscriptionService(session).invoices.get_by_id(invoice_id)
        assert reloaded.paid_minor == total_minor
        assert reloaded.outstanding_minor == 0


@pytest.mark.anyio
async def test_webhook_duplicate_capture_different_event_id_and_late_failure():
    """Different event IDs for the same settled payment and late failures must be ignored."""
    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)
        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")

        ps = PaymentService(session)
        order_payment = await ps.create_payment_order_for_invoice(invoice.id)
        order_id = order_payment.gateway_order_id
        inv_id = invoice.id
        total_minor = invoice.total_minor

    async def send_evt(evt_name: str, pay_id: str, amount: int):
        body = json.dumps({
            "id": f"evt_{uuid.uuid4().hex[:12]}",
            "event": evt_name,
            "payload": {"payment": {"entity": {"id": pay_id, "order_id": order_id, "amount": amount, "currency": "INR"}}},
        }).encode("utf-8")
        sig = compute_hmac_signature(body, settings.razorpay_webhook_secret)
        async with SessionLocal() as s:
            return await PaymentService(s).process_webhook_event(body, sig)

    r1 = await send_evt("payment.captured", f"pay_{uuid.uuid4().hex[:10]}", total_minor)
    assert r1["status"] == "processed"

    r2 = await send_evt("payment.captured", f"pay_{uuid.uuid4().hex[:10]}", total_minor)
    assert r2["status"] == "ignored"
    assert r2["reason"] == "payment_already_settled"

    r3 = await send_evt("payment.failed", f"pay_{uuid.uuid4().hex[:10]}", total_minor)
    assert r3["status"] == "ignored"

    async with SessionLocal() as session:
        inv = await SubscriptionService(session).invoices.get_by_id(inv_id)
        assert inv.status == InvoiceStatus.PAID
        assert inv.paid_minor == total_minor


@pytest.mark.anyio
async def test_notification_failure_does_not_rollback_payment(monkeypatch):
    """Post-commit notification errors must never roll back a valid financial settlement."""
    async def boom(*args, **kwargs):
        raise RuntimeError("SMTP/DB notification outage")

    async with SessionLocal() as session:
        users = UserRepository(session)
        user = await users.get_by_email("developer@billwise.com")
        customer = await users.get_customer_by_user_id(user.id)
        sub_service = SubscriptionService(session)
        sub = await sub_service.create_subscription(customer.id, "starter")
        if sub.status == SubscriptionStatus.TRIALING:
            sub, _ = await sub_service.renew_subscription(sub.id, effective_at=sub.current_period_end)
        _, invoice = await sub_service.change_plan(sub.id, "pro")

        monkeypatch.setattr(NotificationService, "notify_customer", boom)
        ps = PaymentService(session)
        await ps.record_payment(
            invoice_id=invoice.id,
            amount_minor=invoice.total_minor,
            outcome="succeeded",
            gateway="manual",
            idempotency_key=f"notif_resilience_{uuid.uuid4().hex}",
        )
        reloaded = await sub_service.invoices.get_by_id(invoice.id)
        assert reloaded.status == InvoiceStatus.PAID
        assert reloaded.paid_minor == reloaded.total_minor


def test_production_config_rejects_default_secrets():
    """Production live mode must reject insecure development default secrets."""
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            app_env="production",
            fake_gateway_mode=False,
            jwt_secret_key="billwise-dev-super-secret-key-change-in-production-min32chars",
        )
