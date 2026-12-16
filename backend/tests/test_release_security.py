import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select, update

from app.core.celery_app import celery_app, namespace, queue_namespace
from app.core.config import settings
from app.core.database import SessionLocal
from app.main import app
from app.models.system import AuthToken, Notification
from app.services.email_templates import render_email_template


async def login(client, role, passwords):
    return await client.post("/api/auth/login", json={
        "email": f"{role}@billwise.com", "password": passwords[role],
    })


def bearer(response):
    assert response.status_code == 200
    return {"Authorization": "Bearer " + response.json()["access_token"]}


@pytest.mark.anyio
async def test_notification_privacy_and_expiry(auth_mail, portal_passwords, caplog):
    email = f"{uuid.uuid4().hex}@example.com"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        data = {"name": "Private mail", "email": email, "password": secrets.token_urlsafe(24)}
        assert (await client.post("/api/auth/register", json=data)).status_code == 201
        session_tokens = (await client.post("/api/auth/login", json=data)).json()
        headers = {"Authorization": "Bearer " + session_tokens["access_token"]}
        first = auth_mail["verification_token"]
        assert (await client.post("/api/auth/resend-verification", headers=headers)).status_code == 200
        assert first != auth_mail["verification_token"]
        await client.post("/api/auth/forgot-password", json={"email": email})
        issued = [first, auth_mail["verification_token"], auth_mail["reset_token"]]
        async with SessionLocal() as session:
            notices = (await session.scalars(select(Notification).where(
                Notification.recipient_email == email, Notification.event_type.like("auth.%")
            ))).all()
            assert len(notices) == 3 and all(n.details == {} for n in notices)
            # Historical metadata should remain private, even if nested.
            notices[0].details = {"nested": {"verification_token": "legacy-marker"}}
            result = await session.execute(update(AuthToken).where(
                AuthToken.token_hash.in_([hashlib.sha256(t.encode()).hexdigest() for t in issued])
            ).values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=1)))
            assert result.rowcount == 3
            await session.commit()

        for role in ("customer", "staff", "admin"):
            response = await client.get("/api/admin/notifications",
                                        headers=bearer(await login(client, role, portal_passwords)))
            if role != "admin":
                assert response.status_code == 403
                continue
            assert response.status_code == 200
            assert any(row["recipient_email"] == email for row in response.json())
            assert all(row["details"] == {} for row in response.json())
            assert all(t not in response.text and t not in caplog.text for t in issued)

        for path, token in [("verify-email", issued[1]), ("reset-password", issued[2])]:
            for candidate in (token, secrets.token_urlsafe(32)):
                response = await client.post("/api/auth/" + path, json={
                    "token": candidate, "new_password": secrets.token_urlsafe(20)
                })
                assert response.status_code == 400
        await client.post("/api/auth/forgot-password", json={"email": email})
        reset = await client.post("/api/auth/reset-password", json={
            "token": auth_mail["reset_token"], "new_password": secrets.token_urlsafe(20)
        })
        assert reset.status_code == 200
        assert (await client.post("/api/auth/refresh", json={
            "refresh_token": session_tokens["refresh_token"]
        })).status_code == 401


@pytest.mark.parametrize("event,key,path", [
    ("auth.email_verification", "verification_token", "verify-email"),
    ("auth.password_reset", "reset_token", "reset-password"),
])
def test_private_link_uses_fragment(event, key, path):
    _, text, html = render_email_template(event, "Account", {key: "mail-only-marker"})
    link = f"{settings.frontend_url}/{path}#token=mail-only-marker"
    assert link in text and f'href="{link}"' in html


@pytest.mark.anyio
async def test_public_demo_read_only_and_normal_production_lockout(monkeypatch, portal_passwords):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "smtp_host", "mailpit")
    assert not settings.smtp_allowed
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        uid = uuid.uuid4()
        for role in portal_passwords:
            monkeypatch.setattr(settings, f"demo_{role}_password", secrets.token_urlsafe(24))
            assert (await login(client, role, portal_passwords)).status_code == 401
            monkeypatch.setattr(settings, f"demo_{role}_password", portal_passwords[role])
            signed_in = await login(client, role, portal_passwords)
            headers = bearer(signed_in)
            assert (await client.get("/api/auth/me", headers=headers)).status_code == 200
            for method, path in [
                ("POST", "auth/register"), ("POST", "auth/change-password"),
                ("PATCH", "auth/profile"), ("POST", "auth/forgot-password"),
                ("POST", "auth/reset-password"), ("POST", "catalog/plans"),
                ("POST", "customers"), ("POST", "subscriptions/admin/create"),
                ("POST", "invoices/one-time"), ("POST", f"invoices/{uid}/record-payment"),
                ("POST", f"payments/{uid}/refund"), ("POST", "admin/trigger-dunning"),
                ("PATCH", f"admin/staff/{uid}"), ("POST", "cloud/servers"),
                ("DELETE", f"cloud/servers/{uid}"), ("POST", "webhooks/razorpay"),
                ("GET", "invoices/export.csv"), ("GET", "ledger/export.csv"),
                ("GET", "ledger/me/export.csv"),
            ]:
                response = await client.request(method, "/api/" + path, headers=headers, json={})
                assert response.status_code == 403, (method, path)
            monkeypatch.setattr(settings, "demo_mode", False)
            assert (await login(client, role, portal_passwords)).status_code == 401
            assert (await client.get("/api/auth/me", headers=headers)).status_code == 401
            assert (await client.post("/api/auth/refresh", json={
                "refresh_token": signed_in.json()["refresh_token"]
            })).status_code == 401
            monkeypatch.setattr(settings, "demo_mode", True)


def test_broker_result_and_beat_isolation():
    database = settings.database_url
    assert namespace == queue_namespace(database, settings.app_env, settings.demo_mode)
    assert namespace != queue_namespace(database, settings.app_env, not settings.demo_mode)
    assert namespace != queue_namespace(database, "production", settings.demo_mode)
    assert namespace != queue_namespace(database.split("?")[0] + "_other", settings.app_env, settings.demo_mode)
    config = celery_app.conf
    assert config.task_default_queue == namespace
    assert config.broker_transport_options["global_keyprefix"] == namespace + ":"
    assert config.result_backend_transport_options["global_keyprefix"] == namespace + ":"
    assert config.beat_schedule_filename.endswith(namespace)


def test_public_demo_configuration_fails_closed():
    from app.core.config import Settings

    with pytest.raises(ValueError, match="billwise_demo"):
        Settings(app_env="production", demo_mode=True, database_url=settings.database_url)


@pytest.mark.anyio
async def test_local_demo_protected_accounts_and_allowed_edits(monkeypatch, portal_passwords):
    monkeypatch.setattr(settings, "demo_mode", True)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        admin = bearer(await login(client, "admin", portal_passwords))
        staff = (await client.get("/api/admin/staff", headers=admin)).json()
        shared = next(u for u in staff if u["email"] == "staff@billwise.com")
        res = await client.patch("/api/admin/staff/" + shared["id"], headers=admin,
                                 json={"is_active": False})
        assert res.status_code == 403
        assert (await client.post("/api/webhooks/razorpay", json={})).status_code == 403
        customer = bearer(await login(client, "customer", portal_passwords))
        # Submit existing values to exercise an allowed local write.
        current = (await client.get("/api/auth/profile", headers=customer)).json()
        res = await client.patch("/api/auth/profile", headers=customer,
                                 json={"name": current["customer"]["name"]})
        assert res.status_code == 200
