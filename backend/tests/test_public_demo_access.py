import uuid

import httpx
import jwt
import pytest

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import decode_token, hash_password
from app.main import app
from app.models import Customer, Plan, Product, User
from app.models.enums import BillingInterval, UserRole


@pytest.mark.anyio
async def test_demo_login_disabled_when_demo_mode_false(monkeypatch):
    monkeypatch.setattr(settings, "demo_mode", False)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post("/api/auth/demo-login", json={"role": "customer"})
        assert res.status_code == 404


@pytest.mark.anyio
async def test_public_demo_interactive_customer_and_readonly_staff_admin_isolation(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    visitor_email = f"visitor-{suffix}@portfolio-user.org"
    plan_code = f"demo-pub-{suffix}"

    # Ensure seeded portal users & a plan exist in billwise_test
    async with SessionLocal() as session:
        for em, role in (
            ("customer@billwise.com", UserRole.CUSTOMER),
            ("staff@billwise.com", UserRole.STAFF),
            ("admin@billwise.com", UserRole.ADMIN),
        ):
            from sqlalchemy import select
            u = (await session.execute(select(User).where(User.email == em))).scalar_one_or_none()
            if u is None:
                u = User(email=em, hashed_password=hash_password("TempDemoPass123456!"), role=role, is_active=True)
                session.add(u)
                await session.flush()
                if role == UserRole.CUSTOMER:
                    session.add(Customer(user_id=u.id, name="Demo Customer"))
        prod = Product(code=f"dp-{suffix}", name="Demo Prod", is_active=True)
        session.add(prod)
        await session.flush()
        session.add(
            Plan(
                product_id=prod.id,
                code=plan_code,
                name=f"Demo Tier {suffix}",
                price_minor=49900,
                currency="INR",
                billing_interval=BillingInterval.MONTHLY,
                is_active=True,
                features={"entitlements": {"max_servers": 2, "max_vcpus": 4, "max_ram_gb": 8, "load_balancer_allowed": False}, "highlights": []},
            )
        )
        await session.commit()

    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "fake_gateway_mode", True)
    monkeypatch.setattr(settings, "demo_admin_password", "AdminDemoSecret123456")
    monkeypatch.setattr(settings, "demo_staff_password", "StaffDemoSecret123456")
    monkeypatch.setattr(settings, "demo_customer_password", "CustDemoSecret1234567")

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        st = await client.get("/api/auth/demo-status")
        assert st.status_code == 200
        assert st.json() == {"demo_mode": True, "public_demo": True, "local_quick_login": False}

        # 1. Passwordless demo-login for all 3 roles + refresh preserves demo=True
        demo_tokens = {}
        for role in ("customer", "staff", "admin"):
            res = await client.post("/api/auth/demo-login", json={"role": role})
            assert res.status_code == 200, res.text
            access = res.json()["access_token"]
            refresh = res.json()["refresh_token"]
            assert decode_token(access).get("demo") is True
            ref_res = await client.post("/api/auth/refresh", json={"refresh_token": refresh})
            assert ref_res.status_code == 200
            assert decode_token(ref_res.json()["access_token"]).get("demo") is True
            demo_tokens[role] = {"Authorization": f"Bearer {access}"}

        # 2. Shared demo accounts are read-only
        assert (
            await client.post("/api/subscriptions", headers=demo_tokens["customer"], json={"plan_code": plan_code})
        ).status_code == 403
        assert (
            await client.post("/api/catalog/plans", headers=demo_tokens["admin"], json={"code": f"x-{suffix}", "name": "X", "price_minor": 100})
        ).status_code == 403
        assert (
            await client.get("/api/invoices/export.csv", headers=demo_tokens["staff"])
        ).status_code == 403

        # 3. Reserved .example registration rejected
        assert (
            await client.post(
                "/api/auth/register",
                json={"email": f"bad-{suffix}@test.example", "password": "VisitorPass123!", "name": "Bad"},
            )
        ).status_code == 400

        # 4. Visitor self-registers & executes full interactive customer workflow
        reg = await client.post(
            "/api/auth/register",
            json={"email": visitor_email, "password": "VisitorPass123!", "name": "Incognito Visitor"},
        )
        assert reg.status_code == 201, reg.text
        vis_login = await client.post(
            "/api/auth/login",
            json={"email": visitor_email, "password": "VisitorPass123!"},
        )
        assert vis_login.status_code == 200
        vis_hdr = {"Authorization": f"Bearer {vis_login.json()['access_token']}"}

        sub_res = await client.post("/api/subscriptions", headers=vis_hdr, json={"plan_code": plan_code})
        assert sub_res.status_code == 201, sub_res.text
        inv_id = sub_res.json()["invoice"]["id"]

        pay_res = await client.post(
            f"/api/invoices/{inv_id}/simulate-payment",
            headers=vis_hdr,
            json={"outcome": "succeeded"},
        )
        assert pay_res.status_code == 200

        pdf_res = await client.get(f"/api/invoices/{inv_id}/pdf", headers=vis_hdr)
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF")

        srv_res = await client.post(
            "/api/cloud/servers",
            headers=vis_hdr,
            json={"name": "visitor-node-1", "vcpus": 2, "ram_gb": 4, "has_load_balancer": False},
        )
        assert srv_res.status_code == 201
        srv_id = srv_res.json()["server"]["id"]
        assert (await client.delete(f"/api/cloud/servers/{srv_id}", headers=vis_hdr)).status_code == 200

        # 5. Staff & Admin demo accounts NEVER see the visitor's PII, invoice, or subscription
        cust_list = (await client.get("/api/customers", headers=demo_tokens["staff"])).json()
        assert all(c["email"] != visitor_email for c in cust_list)

        inv_list = (await client.get("/api/invoices", headers=demo_tokens["staff"])).json()
        assert all(i["id"] != inv_id for i in inv_list)

        assert (await client.get(f"/api/invoices/{inv_id}", headers=demo_tokens["admin"])).status_code == 404

        # 6. Admin demo ledger & CSV export return 200 (no NameError) and exclude visitor entries
        ledger_res = await client.get("/api/ledger", headers=demo_tokens["admin"])
        assert ledger_res.status_code == 200
        assert all(e["invoice_id"] != inv_id for e in ledger_res.json())
        csv_res = await client.get("/api/ledger/export.csv", headers=demo_tokens["admin"])
        assert csv_res.status_code == 403


@pytest.mark.anyio
async def test_local_quick_login_dev_only_and_skip_trial(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "demo_mode", False)

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        status_res = await client.get("/api/auth/demo-status")
        assert status_res.status_code == 200
        assert status_res.json()["local_quick_login"] is True

        # Local dev quick login issues unrestricted session (is_demo_session=False)
        adm = await client.post("/api/auth/demo-login", json={"role": "admin"})
        assert adm.status_code == 200
        adm_hdr = {"Authorization": f"Bearer {adm.json()['access_token']}"}
        prof = (await client.get("/api/auth/profile", headers=adm_hdr)).json()
        assert prof["is_demo_session"] is False

        # Production can never enable local_quick_login
        monkeypatch.setattr(settings, "app_env", "production")
        assert settings.local_quick_login is False
        blocked = await client.post("/api/auth/demo-login", json={"role": "admin"})
        assert blocked.status_code == 404
        monkeypatch.setattr(settings, "app_env", "development")

        # skip_trial=True on a trial-eligible plan starts active billing immediately with an open invoice
        email = f"skip.trial.{uuid.uuid4().hex[:8]}@example.com"
        reg = await client.post(
            "/api/auth/register",
            json={"email": email, "password": "VisitorPass123!", "name": "Skip Trial User"},
        )
        assert reg.status_code == 201
        tok = (await client.post("/api/auth/login", json={"email": email, "password": "VisitorPass123!"})).json()["access_token"]
        sub_res = await client.post(
            "/api/subscriptions",
            headers={"Authorization": f"Bearer {tok}"},
            json={"plan_code": "starter", "skip_trial": True},
        )
        assert sub_res.status_code == 201, sub_res.text
        body = sub_res.json()
        assert body["subscription"]["status"] == "active"
        assert body["invoice"] is not None
        assert body["invoice"]["status"] == "open"
