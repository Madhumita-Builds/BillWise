import asyncio
import csv
import io
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select

from app.api.admin import get_admin_analytics
from app.core.database import SessionLocal
from app.jobs.renewals import process_due_renewals
from app.main import app
from app.models import BillingCycle, Customer, Invoice, Plan, Subscription, User
from app.models.enums import BillingInterval, SubscriptionStatus as Status
from app.services.subscription_service import SubscriptionService


async def sign_in(client, email, password):
    response = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return {"Authorization": "Bearer " + response.json()["access_token"]}


async def new_customer(client):
    email = f"{uuid.uuid4().hex}@example.com"
    password = secrets.token_urlsafe(18)
    response = await client.post("/api/auth/register", json={
        "email": email, "password": password, "name": "Trial customer",
    })
    assert response.status_code == 201
    async with SessionLocal() as session:
        cid = await session.scalar(select(Customer.id).join(User).where(User.email == email))
    return cid, await sign_in(client, email, password)


@pytest.mark.anyio
async def test_trial_coupon_switch_expiry_and_concurrent_scan():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        cid, headers = await new_customer(client)
        url = "/api/subscriptions"
        rejected = await client.post(url, headers=headers, json={
            "plan_code": "starter", "coupon_code": "WELCOME20"
        })
        assert rejected.status_code == 400 and "trial" in rejected.json()["detail"]
        response = await client.post(url, headers=headers, json={"plan_code": "starter"})
        assert response.status_code == 201
        data = response.json()
        sub = data["subscription"]
        sid = uuid.UUID(sub["id"])
        assert sub["status"] == "trialing" and data["invoice"] is None
        end = datetime.fromisoformat(sub["trial_ends_at"].replace("Z", "+00:00"))
        assert end == datetime.fromisoformat(sub["current_period_start"].replace("Z", "+00:00")) + timedelta(days=14)
        for plan in ("pro", "starter"):
            changed = await client.post(f"{url}/{sid}/change-plan", headers=headers,
                                        json={"new_plan_code": plan})
            assert changed.status_code == 200 and changed.json()["invoice"] is None
            assert changed.json()["subscription"]["trial_ends_at"] == sub["trial_ends_at"]

        async with SessionLocal() as session:
            _, early = await SubscriptionService(session).renew_subscription(sid, end - timedelta(seconds=1))
            assert early is None
            assert not await session.scalar(select(Invoice.id).where(Invoice.customer_id == cid))

        await asyncio.gather(process_due_renewals(end), process_due_renewals(end))
        await process_due_renewals(end)
        async with SessionLocal() as session:
            active = await session.get(Subscription, sid)
            assert active.status == Status.ACTIVE and active.current_period_start == end
            assert active.current_period_end > end
            invoice = (await session.scalars(select(Invoice).where(Invoice.subscription_id == sid))).one()
            assert invoice.subtotal_minor == active.agreed_price_minor
            assert invoice.paid_minor == 0 and invoice.outstanding_minor == invoice.total_minor
            assert await session.scalar(select(func.count(BillingCycle.id)).where(
                BillingCycle.subscription_id == sid)) == 1


@pytest.mark.anyio
@pytest.mark.parametrize("immediate", [True, False])
async def test_staff_trial_cancel_and_repeat_across_plans(portal_passwords, immediate):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        cid, customer = await new_customer(client)
        staff = await sign_in(client, "staff@billwise.com", portal_passwords["staff"])
        result = await client.post("/api/subscriptions/admin/create", headers=staff,
                                   json={"customer_id": str(cid), "plan_code": "starter"})
        assert result.status_code == 201
        sub = result.json()["subscription"]
        assert sub["status"] == "trialing" and result.json()["invoice"] is None
        sid = uuid.UUID(sub["id"])
        cancelled = await client.post(f"/api/subscriptions/{sid}/cancel", headers=customer,
                                      json={"immediate": immediate})
        assert cancelled.status_code == 200
        async with SessionLocal() as session:
            svc = SubscriptionService(session)
            ended, invoice = await svc.renew_subscription(
                sid, datetime.fromisoformat(sub["trial_ends_at"].replace("Z", "+00:00"))
            )
            assert ended.status == Status.CANCELLED and invoice is None
            assert not await session.scalar(select(Invoice.id).where(Invoice.subscription_id == sid))
        next_sub = await client.post("/api/subscriptions", headers=customer, json={"plan_code": "pro"})
        assert next_sub.status_code == 201 and next_sub.json()["invoice"]
        assert next_sub.json()["subscription"]["status"] == "active"


@pytest.mark.anyio
async def test_contracted_revenue_and_renewal_projection():
    async with SessionLocal() as session:
        before = await get_admin_analytics(session)
        monthly = Plan(name="Monthly", code=uuid.uuid4().hex, price_minor=79900)
        annual = Plan(name="Annual", code=uuid.uuid4().hex, price_minor=120006,
                      billing_interval=BillingInterval.YEARLY)
        session.add_all([monthly, annual])
        await session.flush()
        now = datetime.now(timezone.utc)

        async def contract(plan, price, status=Status.ACTIVE):
            user = User(email=f"{uuid.uuid4().hex}@example.com", hashed_password="disabled")
            session.add(user)
            await session.flush()
            customer = Customer(user_id=user.id, name="Forecast")
            session.add(customer)
            await session.flush()
            sub = Subscription(customer_id=customer.id, plan_id=plan.id, status=status,
                               current_period_start=now - timedelta(days=31), current_period_end=now - timedelta(days=1),
                               agreed_price_minor=price)
            session.add(sub)
            await session.flush()
            return str(sub.id)

        old = await contract(monthly, monthly.price_minor)
        monthly.price_minor = 99900
        new = await contract(monthly, monthly.price_minor)
        pair = await get_admin_analytics(session)
        assert pair["mrr_minor"] - before["mrr_minor"] == 179800
        assert pair["arr_minor"] - before["arr_minor"] == 179800 * 12
        legacy = await contract(monthly, None)
        yearly = await contract(annual, annual.price_minor)
        free = await contract(monthly, 0)
        overdue = await contract(monthly, 123, Status.PAST_DUE)
        for status in (Status.CANCELLED, Status.TRIALING, Status.PAUSED, Status.SUSPENDED, Status.EXPIRED):
            await contract(monthly, 99999, status)
        final = await get_admin_analytics(session)
        assert final["arr_minor"] - pair["arr_minor"] == 99900 * 12 + 120006
        assert final["mrr_minor"] == (final["arr_minor"] + 6) // 12
        events = {e["id"]: e["renewal_amount_minor"] for e in final["billing_calendar"]}
        for sid, amount in [(old, 79900), (new, 99900), (legacy, 99900), (yearly, 120006),
                            (free, 0), (overdue, 123)]:
            assert events[sid] == amount
        await session.rollback()


def test_csv_registrations_are_unique():
    from app.api import ledger, payments

    routes = [r for router in (payments.router, ledger.router) for r in router.routes
              if r.path.endswith("export.csv") and "GET" in r.methods]
    assert sorted(r.path for r in routes) == [
        "/api/invoices/export.csv", "/api/ledger/export.csv", "/api/ledger/me/export.csv"
    ]
    assert len({app.openapi()["paths"][r.path]["get"]["operationId"] for r in routes}) == 3


@pytest.mark.anyio
async def test_csv_permissions_and_filters(portal_passwords):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        cid, customer = await new_customer(client)
        response = await client.post("/api/subscriptions", headers=customer, json={"plan_code": "enterprise"})
        assert response.status_code == 201
        sub = response.json()["subscription"]
        assert sub["status"] == "active" and sub["trial_ends_at"] is None
        inv = response.json()["invoice"]
        staff = await sign_in(client, "staff@billwise.com", portal_passwords["staff"])
        for path in ("/api/ledger/export.csv", "/api/invoices/export.csv"):
            assert (await client.get(path)).status_code in (401, 403)
            assert (await client.get(path, headers=customer)).status_code == 403

        async def rows(path, headers, params=None):
            res = await client.get(path, headers=headers, params=params)
            assert res.status_code == 200 and res.headers["content-type"].startswith("text/csv")
            return list(csv.DictReader(io.StringIO(res.text)))

        params = {"customer_id": str(cid), "q": inv["number"], "status": "open"}
        invoices = await rows("/api/invoices/export.csv", staff, params)
        assert len(invoices) == 1
        assert list(invoices[0]) == "number customer_id status currency total_minor paid_minor outstanding_minor issued_at due_at paid_at".split()
        assert invoices[0]["number"] == inv["number"]
        assert int(invoices[0]["outstanding_minor"]) == inv["total_minor"]
        assert not await rows("/api/invoices/export.csv", staff, {**params, "status": "paid"})
        entries = await rows("/api/ledger/export.csv", staff, {
            "customer_id": str(cid), "invoice_id": inv["id"], "entry_type": "invoice_created"
        })
        assert len(entries) == 1
        assert list(entries[0]) == "id customer_id invoice_id entry_type amount_minor currency reference_id description created_at".split()
        assert int(entries[0]["amount_minor"]) == inv["total_minor"]
        assert entries == await rows("/api/ledger/me/export.csv", customer)
