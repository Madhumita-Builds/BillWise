import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.plan_entitlements import resolve_plan_entitlements
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models import Notification, Plan, Product, User
from app.models.enums import BillingInterval, UserRole
from app.services.subscription_service import SubscriptionService


@pytest.mark.anyio
async def test_subscription_price_grandfathering_full_lifecycle():
    suffix = uuid.uuid4().hex[:8]
    plan_code = f"gf-plan-{suffix}"
    up_code = f"gf-up-{suffix}"

    async with SessionLocal() as session:
        admin = User(
            email=f"gf-admin-{suffix}@example.com",
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        cust_a_user = User(
            email=f"gf-a-{suffix}@example.com",
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.CUSTOMER,
            is_active=True,
        )
        cust_b_user = User(
            email=f"gf-b-{suffix}@example.com",
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.CUSTOMER,
            is_active=True,
        )
        session.add_all([admin, cust_a_user, cust_b_user])
        await session.flush()

        prod = Product(code=f"gf-prod-{suffix}", name="Grandfather Prod", is_active=True)
        session.add(prod)
        await session.flush()

        up_plan = Plan(
            product_id=prod.id,
            code=up_code,
            name="GF Business",
            price_minor=149900,
            currency="INR",
            billing_interval=BillingInterval.MONTHLY,
            is_active=True,
        )
        session.add(up_plan)
        await session.commit()
        admin_id = admin.id

    admin_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(admin_id), 'role': 'admin'})}"
    }

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # Create ₹499 plan
        p_res = await client.post(
            "/api/catalog/plans",
            headers=admin_headers,
            json={
                "code": plan_code,
                "name": "GF Starter",
                "price_minor": 49900,
                "billing_interval": "monthly",
                "entitlements": {
                    "max_servers": 2,
                    "max_vcpus": 4,
                    "max_ram_gb": 8,
                    "load_balancer_allowed": False,
                },
            },
        )
        assert p_res.status_code == 201
        plan_id = p_res.json()["id"]

        # Register & login Customer A and Customer B
        for email in (f"gf-ca-{suffix}@example.com", f"gf-cb-{suffix}@example.com"):
            r = await client.post(
                "/api/auth/register",
                json={"email": email, "password": "StrongPass123!", "name": "GF User"},
            )
            assert r.status_code == 201

        tok_a = (
            await client.post(
                "/api/auth/login",
                json={"email": f"gf-ca-{suffix}@example.com", "password": "StrongPass123!"},
            )
        ).json()["access_token"]
        tok_b = (
            await client.post(
                "/api/auth/login",
                json={"email": f"gf-cb-{suffix}@example.com", "password": "StrongPass123!"},
            )
        ).json()["access_token"]
        hdr_a = {"Authorization": f"Bearer {tok_a}"}
        hdr_b = {"Authorization": f"Bearer {tok_b}"}

        # 1. Customer A subscribes at ₹499
        sub_a_res = await client.post(
            "/api/subscriptions", headers=hdr_a, json={"plan_code": plan_code}
        )
        assert sub_a_res.status_code == 201
        sub_a = sub_a_res.json()["subscription"]
        inv_a1 = sub_a_res.json()["invoice"]
        assert sub_a["agreed_price_minor"] == 49900
        assert inv_a1["subtotal_minor"] == 49900

        # 2. Admin increases catalog price to ₹799
        upd_res = await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={"price_minor": 79900},
        )
        assert upd_res.status_code == 200

        # 3. Customer A's renewal remains ₹499
        async with SessionLocal() as session:
            sub_a_obj = await SubscriptionService(session).get_subscription(sub_a["id"])
            _, renew_a = await SubscriptionService(session).renew_subscription(
                sub_a_obj.id, effective_at=sub_a_obj.current_period_end
            )
            assert renew_a.subtotal_minor == 49900
            assert renew_a.total_minor == 58882  # 49900 + 18% GST

        # 4 & 5. Customer B subscribes at ₹799 and renews at ₹799
        sub_b_res = await client.post(
            "/api/subscriptions", headers=hdr_b, json={"plan_code": plan_code}
        )
        assert sub_b_res.status_code == 201
        sub_b = sub_b_res.json()["subscription"]
        assert sub_b["agreed_price_minor"] == 79900

        async with SessionLocal() as session:
            sub_b_obj = await SubscriptionService(session).get_subscription(sub_b["id"])
            _, renew_b = await SubscriptionService(session).renew_subscription(
                sub_b_obj.id, effective_at=sub_b_obj.current_period_end
            )
            assert renew_b.subtotal_minor == 79900
            assert renew_b.total_minor == 94282

        # 8. Archive and restore do not corrupt agreed_price_minor
        assert (
            await client.patch(
                f"/api/catalog/plans/{plan_id}",
                headers=admin_headers,
                json={"is_archived": True},
            )
        ).status_code == 200
        assert (
            await client.patch(
                f"/api/catalog/plans/{plan_id}",
                headers=admin_headers,
                json={"is_archived": False},
            )
        ).status_code == 200

        me_a_after = (await client.get("/api/subscriptions/me", headers=hdr_a)).json()
        assert me_a_after["agreed_price_minor"] == 49900
        assert me_a_after["plan"]["price_minor"] == 79900

        # 6. Upgrade uses agreed ₹499 old price and establishes ₹1,499 new agreed price; downgrade sets ₹799
        up_res = await client.post(
            f"/api/subscriptions/{sub_a['id']}/change-plan",
            headers=hdr_a,
            json={"new_plan_code": up_code},
        )
        assert up_res.status_code == 200
        assert up_res.json()["subscription"]["agreed_price_minor"] == 149900

        down_res = await client.post(
            f"/api/subscriptions/{sub_a['id']}/change-plan",
            headers=hdr_a,
            json={"new_plan_code": plan_code},
        )
        assert down_res.status_code == 200
        assert down_res.json()["subscription"]["agreed_price_minor"] == 79900

        # 7. Historical invoice A1 remains unchanged
        inv_a1_after = (
            await client.get(f"/api/invoices/{inv_a1['id']}", headers=hdr_a)
        ).json()
        assert inv_a1_after["subtotal_minor"] == 49900


@pytest.mark.anyio
async def test_builtin_and_ambiguous_legacy_plan_entitlements():
    async with SessionLocal() as session:
        plans = (await session.execute(select(Plan))).scalars().all()
        by_code = {p.code: p for p in plans}
        if "pro" in by_code:
            pro_ent = resolve_plan_entitlements(by_code["pro"])
            assert pro_ent["max_servers"] == 5
            assert pro_ent["load_balancer_allowed"] is True
            assert pro_ent["ambiguous_legacy"] is False

    class FakeLegacy:
        code = "unknown_legacy_custom"
        name = "Unknown Legacy"
        features = ["Priority Support", "Custom Branding"]

    amb = resolve_plan_entitlements(FakeLegacy())
    assert amb["max_servers"] == 1
    assert amb["max_vcpus"] == 1
    assert amb["max_ram_gb"] == 2
    assert amb["load_balancer_allowed"] is False
    assert amb["ambiguous_legacy"] is True


@pytest.mark.anyio
async def test_email_verification_and_password_reset_session_invalidation(auth_mail):
    suffix = uuid.uuid4().hex[:8]
    email = f"sec-e2e-{suffix}@example.com"
    transport = httpx.ASGITransport(app=app)

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={"email": email, "password": "OldPassword123!", "name": "Sec User"},
        )
        assert reg.status_code == 201

        async with SessionLocal() as session:
            notif = (
                await session.execute(
                    select(Notification).where(
                        Notification.recipient_email == email,
                        Notification.event_type == "auth.email_verification",
                    )
                )
            ).scalar_one()
            assert notif.details == {}
            verify_token = auth_mail["verification_token"]

        # Valid verification token succeeds; reuse fails
        v1 = await client.post("/api/auth/verify-email", json={"token": verify_token})
        assert v1.status_code == 200
        v2 = await client.post("/api/auth/verify-email", json={"token": verify_token})
        assert v2.status_code == 400

        # Login to obtain session token before password reset
        old_tok = (
            await client.post(
                "/api/auth/login",
                json={"email": email, "password": "OldPassword123!"},
            )
        ).json()["access_token"]
        old_hdr = {"Authorization": f"Bearer {old_tok}"}
        assert (await client.get("/api/auth/me", headers=old_hdr)).status_code == 200

        # Request reset token
        fp = await client.post("/api/auth/forgot-password", json={"email": email})
        assert fp.status_code == 200

        async with SessionLocal() as session:
            reset_notif = (
                await session.execute(
                    select(Notification).where(
                        Notification.recipient_email == email,
                        Notification.event_type == "auth.password_reset",
                    )
                )
            ).scalar_one()
            assert reset_notif.details == {}
            reset_token = auth_mail["reset_token"]

        # Sleep > 1s or ensure password_changed_at >= iat; JWT iat is second-resolution
        import asyncio
        await asyncio.sleep(1.1)

        rp1 = await client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "NewPassword123!"},
        )
        assert rp1.status_code == 200

        # Reused reset token rejected
        rp2 = await client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "AnotherPassword123!"},
        )
        assert rp2.status_code == 400

        # Old password rejected
        assert (
            await client.post(
                "/api/auth/login",
                json={"email": email, "password": "OldPassword123!"},
            )
        ).status_code == 401

        # Existing session token invalidated
        assert (await client.get("/api/auth/me", headers=old_hdr)).status_code == 401

        # New password works
        new_login = await client.post(
            "/api/auth/login",
            json={"email": email, "password": "NewPassword123!"},
        )
        assert new_login.status_code == 200


@pytest.mark.anyio
async def test_manual_repro_growth_cloud_grandfathering_and_lb_unlock():
    """Reproduces the manual Alice Growth Cloud scenario end-to-end:
    - Customer A subscribes at ₹799 (3 servers, 6 vCPU, 12 GB, LB=false)
    - Pays invoice ₹942.82
    - Admin edits plan to ₹999 (5 servers, 10 vCPU, 20 GB, LB=true)
    - Customer A keeps agreed_price_minor=79900 on /subscriptions/me and renewal,
      historical invoice/payment/ledger remain unchanged,
      LB unlocks without resubscribing, and 4th server deploys cleanly.
    - New Customer B subscribes at ₹999.
    """
    from app.models import Invoice, LedgerEntry, Payment
    from app.models.enums import LedgerEntryType

    suffix = uuid.uuid4().hex[:8]
    plan_code = f"growth-repro-{suffix}"

    async with SessionLocal() as session:
        admin = User(
            email=f"repro-adm-{suffix}@example.com",
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        session.add(admin)
        await session.commit()
        admin_id = admin.id

    admin_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(admin_id), 'role': 'admin'})}"
    }
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        plan_res = await client.post(
            "/api/catalog/plans",
            headers=admin_headers,
            json={
                "code": plan_code,
                "name": f"Growth Cloud {suffix}",
                "price_minor": 79900,
                "billing_interval": "monthly",
                "entitlements": {
                    "max_servers": 3,
                    "max_vcpus": 6,
                    "max_ram_gb": 12,
                    "load_balancer_allowed": False,
                },
            },
        )
        assert plan_res.status_code == 201
        plan_id = plan_res.json()["id"]

        for em in (f"alice-{suffix}@example.com", f"bob-{suffix}@example.com"):
            assert (
                await client.post(
                    "/api/auth/register",
                    json={"email": em, "password": "StrongPass123!", "name": "Repro User"},
                )
            ).status_code == 201

        tok_alice = (
            await client.post(
                "/api/auth/login",
                json={"email": f"alice-{suffix}@example.com", "password": "StrongPass123!"},
            )
        ).json()["access_token"]
        tok_bob = (
            await client.post(
                "/api/auth/login",
                json={"email": f"bob-{suffix}@example.com", "password": "StrongPass123!"},
            )
        ).json()["access_token"]
        hdr_alice = {"Authorization": f"Bearer {tok_alice}"}
        hdr_bob = {"Authorization": f"Bearer {tok_bob}"}

        # Alice subscribes at ₹799 and pays ₹942.82
        sub_a = (
            await client.post("/api/subscriptions", headers=hdr_alice, json={"plan_code": plan_code})
        ).json()
        inv_id = sub_a["invoice"]["id"]
        assert sub_a["invoice"]["total_minor"] == 94282
        assert (
            await client.post(
                f"/api/invoices/{inv_id}/simulate-payment",
                headers=hdr_alice,
                json={"outcome": "succeeded"},
            )
        ).status_code == 200

        # Deploy 3 servers (2 vCPU / 4 GB each), LB blocked initially
        for i in range(3):
            assert (
                await client.post(
                    "/api/cloud/servers",
                    headers=hdr_alice,
                    json={"name": f"srv-{i+1}", "vcpus": 2, "ram_gb": 4, "has_load_balancer": False},
                )
            ).status_code == 201
        assert (
            await client.post(
                "/api/cloud/servers",
                headers=hdr_alice,
                json={"name": "lb-blocked", "vcpus": 1, "ram_gb": 1, "has_load_balancer": True},
            )
        ).status_code == 403

        # Admin updates plan to ₹999, 5 servers, 10 vCPU, 20 GB RAM, LB=True
        assert (
            await client.patch(
                f"/api/catalog/plans/{plan_id}",
                headers=admin_headers,
                json={
                    "price_minor": 99900,
                    "entitlements": {
                        "max_servers": 5,
                        "max_vcpus": 10,
                        "max_ram_gb": 20,
                        "load_balancer_allowed": True,
                    },
                },
            )
        ).status_code == 200

        # Alice's /subscriptions/me still returns agreed_price_minor=79900 and catalog price=99900
        me_a = (await client.get("/api/subscriptions/me", headers=hdr_alice)).json()
        assert me_a["agreed_price_minor"] == 79900
        assert me_a["plan"]["price_minor"] == 99900

        # Alice's cloud limits unlocked LB and 5 servers; 4th server with LB=True succeeds
        cloud_a = (await client.get("/api/cloud/resources", headers=hdr_alice)).json()
        assert cloud_a["limits"]["load_balancer_allowed"] is True
        assert cloud_a["limits"]["max_servers"] == 5
        assert (
            await client.post(
                "/api/cloud/servers",
                headers=hdr_alice,
                json={"name": "srv-4-lb", "vcpus": 2, "ram_gb": 4, "has_load_balancer": True},
            )
        ).status_code == 201

        # Bob subscribes at new ₹999 catalog price
        sub_b = (
            await client.post("/api/subscriptions", headers=hdr_bob, json={"plan_code": plan_code})
        ).json()
        assert sub_b["subscription"]["agreed_price_minor"] == 99900
        assert sub_b["invoice"]["subtotal_minor"] == 99900

        # Historical invoice, payment, and ledger for Alice remain ₹942.82
        async with SessionLocal() as session:
            inv_obj = await session.get(Invoice, inv_id)
            assert inv_obj.total_minor == 94282
            assert inv_obj.paid_minor == 94282
            pay_rows = (
                await session.execute(select(Payment).where(Payment.invoice_id == inv_obj.id))
            ).scalars().all()
            assert len(pay_rows) == 1 and pay_rows[0].amount_minor == 94282
            led_rows = (
                await session.execute(
                    select(LedgerEntry).where(
                        LedgerEntry.invoice_id == inv_obj.id,
                        LedgerEntry.entry_type == LedgerEntryType.PAYMENT_SUCCESS,
                    )
                )
            ).scalars().all()
            assert len(led_rows) == 1 and led_rows[0].amount_minor == 94282
