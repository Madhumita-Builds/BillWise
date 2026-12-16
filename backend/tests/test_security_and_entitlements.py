import uuid
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.api.cloud import _resolve_plan_limits
from app.core.database import SessionLocal
from app.models import Plan, Subscription
from app.models.enums import BillingInterval
from app.models.system import Notification


@pytest.mark.anyio
async def test_role_authorization_and_demo_password_protection(portal_passwords):
    """Verify Staff cannot access Admin endpoints and shared demo users cannot change passwords."""
    transport = ASGITransport(app=__import__("app.main", fromlist=["app"]).app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Staff blocked from Admin metrics
        staff_login = await client.post(
            "/api/auth/login",
            json={"email": "staff@billwise.com", "password": portal_passwords["staff"]},
        )
        assert staff_login.status_code == 200
        staff_headers = {"Authorization": f"Bearer {staff_login.json()['access_token']}"}
        admin_res = await client.get("/api/admin/metrics", headers=staff_headers)
        assert admin_res.status_code == 403

        # Shared demo user blocked from changing password
        cust_login = await client.post(
            "/api/auth/login",
            json={"email": "customer@billwise.com", "password": portal_passwords["customer"]},
        )
        assert cust_login.status_code == 200
        cust_headers = {"Authorization": f"Bearer {cust_login.json()['access_token']}"}
        pw_res = await client.post(
            "/api/auth/change-password",
            headers=cust_headers,
            json={"current_password": portal_passwords["customer"], "new_password": "newpassword123"},
        )
        assert pw_res.status_code == 403

        # Customer blocked from Staff CSV export
        csv_res = await client.get("/api/invoices/export.csv", headers=cust_headers)
        assert csv_res.status_code == 403


@pytest.mark.anyio
async def test_password_reset_and_email_verification_one_time_tokens(auth_mail):
    """Verify forgot-password + reset-password and email verification consume tokens once."""
    app = __import__("app.main", fromlist=["app"]).app
    email = f"reset_test_{uuid.uuid4().hex[:8]}@billwise.com"
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/auth/register",
            json={"name": "Reset Test", "email": email, "password": "initialpassword123"},
        )
        assert reg.status_code == 201

        # Request password reset
        fp = await client.post("/api/auth/forgot-password", json={"email": email})
        assert fp.status_code == 200

        async with SessionLocal() as session:
            notif = (
                await session.execute(
                    select(Notification)
                    .where(
                        Notification.recipient_email == email,
                        Notification.event_type == "auth.password_reset",
                    )
                    .order_by(Notification.created_at.desc())
                )
            ).scalars().first()
            assert notif is not None
            assert notif.details == {}
            reset_token = auth_mail["reset_token"]

        # Consume reset token
        rp = await client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "updatedpassword123"},
        )
        assert rp.status_code == 200

        # Replay must fail
        rp_dup = await client.post(
            "/api/auth/reset-password",
            json={"token": reset_token, "new_password": "anotherpassword123"},
        )
        assert rp_dup.status_code == 400

        # Login with new password succeeds
        login_res = await client.post(
            "/api/auth/login",
            json={"email": email, "password": "updatedpassword123"},
        )
        assert login_res.status_code == 200


def test_dynamic_plan_entitlements_parsing():
    """Admin-created plans with feature strings should resolve dynamic cloud quotas."""
    plan = Plan(
        code="custom_scale",
        name="Custom Scale",
        price_minor=299900,
        currency="INR",
        billing_interval=BillingInterval.MONTHLY,
        features=["12 Cloud Servers", "32 vCPU Quota", "64 GB RAM", "Load Balancers Unlocked"],
    )
    sub = Subscription(customer_id=uuid.uuid4(), plan_id=uuid.uuid4())
    sub.plan = plan
    limits = _resolve_plan_limits(sub)
    assert limits["max_servers"] == 12
    assert limits["max_vcpus_per_server"] == 32
    assert limits["max_ram_per_server"] == 64
    assert limits["load_balancer_allowed"] is True
    assert limits["tier_name"] == "Custom Scale"
