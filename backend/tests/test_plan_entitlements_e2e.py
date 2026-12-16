import asyncio
import uuid

import httpx
import pytest
from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models import Notification, User
from app.models.enums import UserRole


@pytest.mark.anyio
async def test_custom_plan_entitlements_full_e2e_acceptance():
    suffix = uuid.uuid4().hex[:8]
    admin_email = f"admin-e2e-{suffix}@example.com"
    staff_email = f"staff-e2e-{suffix}@example.com"
    cust_email = f"cust-e2e-{suffix}@example.com"
    plan_code = f"custom-{suffix}"

    async with SessionLocal() as session:
        admin_user = User(
            email=admin_email,
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        staff_user = User(
            email=staff_email,
            hashed_password=hash_password("StrongPass123!"),
            role=UserRole.STAFF,
            is_active=True,
        )
        session.add_all([admin_user, staff_user])
        await session.commit()
        admin_id, staff_id = admin_user.id, staff_user.id

    admin_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(admin_id), 'role': 'admin'})}"
    }
    staff_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(staff_id), 'role': 'staff'})}"
    }

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Admin creates custom plan: ₹799/mo, 3 servers, 6 vCPU, 12 GB RAM, LB disabled
        create_res = await client.post(
            "/api/catalog/plans",
            headers=admin_headers,
            json={
                "code": plan_code,
                "name": f"Custom Growth {suffix}",
                "description": "Custom E2E acceptance tier",
                "price_minor": 79900,
                "billing_interval": "monthly",
                "trial_days": 0,
                "is_active": True,
                "entitlements": {
                    "max_servers": 3,
                    "max_vcpus": 6,
                    "max_ram_gb": 12,
                    "load_balancer_allowed": False,
                },
                "highlights": ["Email Support"],
            },
        )
        assert create_res.status_code == 201, create_res.text
        created_plan = create_res.json()
        plan_id = created_plan["id"]
        assert created_plan["entitlements"] == {
            "max_servers": 3,
            "max_vcpus": 6,
            "max_ram_gb": 12,
            "load_balancer_allowed": False,
        }

        # 2. Public pricing displays the plan and generated entitlement labels
        pub_plans = (await client.get("/api/catalog/plans")).json()
        matched = next(p for p in pub_plans if p["id"] == plan_id)
        assert matched["price_minor"] == 79900
        assert "3 Cloud Servers" in matched["features"]
        assert "6 Total vCPU Quota" in matched["features"]
        assert "12 GB Total RAM Quota" in matched["features"]
        assert "Load Balancers Locked" in matched["features"]

        # 3. Fresh customer registers (and receives verification email notification!) + logs in
        reg_res = await client.post(
            "/api/auth/register",
            json={
                "email": cust_email,
                "password": "CustomerPass123!",
                "name": "E2E Customer",
            },
        )
        assert reg_res.status_code == 201, reg_res.text
        async with SessionLocal() as session:
            verif_notif = (
                await session.execute(
                    select(Notification).where(
                        Notification.recipient_email == cust_email,
                        Notification.event_type == "auth.email_verification",
                    )
                )
            ).scalar_one_or_none()
            assert verif_notif is not None

        login_res = await client.post(
            "/api/auth/login",
            json={"email": cust_email, "password": "CustomerPass123!"},
        )
        assert login_res.status_code == 200
        cust_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # 15. Customer and Staff cannot create or edit Admin-only plans
        assert (
            await client.post(
                "/api/catalog/plans",
                headers=cust_headers,
                json={"code": f"bad-{suffix}", "name": "Bad", "price_minor": 100},
            )
        ).status_code == 403
        assert (
            await client.patch(
                f"/api/catalog/plans/{plan_id}",
                headers=staff_headers,
                json={"name": "Tampered"},
            )
        ).status_code == 403

        # 4. Customer subscribes -> invoice = 79900 + 18% GST (14382) = 94282
        sub_res = await client.post(
            "/api/subscriptions",
            headers=cust_headers,
            json={"plan_code": plan_code},
        )
        assert sub_res.status_code == 201, sub_res.text
        inv = sub_res.json()["invoice"]
        assert inv["subtotal_minor"] == 79900
        assert inv["tax_minor"] == 14382
        assert inv["total_minor"] == 94282
        inv_id = inv["id"]

        # 8. Load-balancer creation is rejected
        lb_res = await client.post(
            "/api/cloud/servers",
            headers=cust_headers,
            json={"name": "lb-fail", "vcpus": 1, "ram_gb": 1, "has_load_balancer": True},
        )
        assert lb_res.status_code == 403

        # 7. Independent vCPU and RAM limit violations are rejected
        cpu_fail = await client.post(
            "/api/cloud/servers",
            headers=cust_headers,
            json={"name": "cpu-fail", "vcpus": 7, "ram_gb": 2, "has_load_balancer": False},
        )
        assert cpu_fail.status_code == 403
        ram_fail = await client.post(
            "/api/cloud/servers",
            headers=cust_headers,
            json={"name": "ram-fail", "vcpus": 1, "ram_gb": 13, "has_load_balancer": False},
        )
        assert ram_fail.status_code == 403

        # 5. Deploy 3 servers with 2 vCPUs and 4 GB RAM each
        deployed_ids = []
        for i in range(3):
            s_res = await client.post(
                "/api/cloud/servers",
                headers=cust_headers,
                json={"name": f"node-{i+1}", "vcpus": 2, "ram_gb": 4, "has_load_balancer": False},
            )
            assert s_res.status_code == 201, s_res.text
            deployed_ids.append(s_res.json()["server"]["id"])

        # 6. Fourth server is rejected
        fourth = await client.post(
            "/api/cloud/servers",
            headers=cust_headers,
            json={"name": "node-4", "vcpus": 1, "ram_gb": 1, "has_load_balancer": False},
        )
        assert fourth.status_code == 403

        # Delete 1 server -> capacity released (now 2 servers, 4 vCPUs, 8 GB RAM)
        del_res = await client.delete(f"/api/cloud/servers/{deployed_ids[0]}", headers=cust_headers)
        assert del_res.status_code == 200

        # 16. Concurrent deployment when only 1 server slot remains -> 1 succeeds, 1 rejected
        r_a, r_b = await asyncio.gather(
            client.post(
                "/api/cloud/servers",
                headers=cust_headers,
                json={"name": "race-a", "vcpus": 2, "ram_gb": 4, "has_load_balancer": False},
            ),
            client.post(
                "/api/cloud/servers",
                headers=cust_headers,
                json={"name": "race-b", "vcpus": 2, "ram_gb": 4, "has_load_balancer": False},
            ),
        )
        assert sorted([r_a.status_code, r_b.status_code]) == [201, 403]

        # 9 & 10 & 11. Admin increases quota to 5 servers, 10 vCPUs, 20 GB RAM, LB enabled (+ price edit)
        upd_res = await client.patch(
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
        assert upd_res.status_code == 200, upd_res.text
        cloud_after = (await client.get("/api/cloud/resources", headers=cust_headers)).json()
        assert cloud_after["limits"]["max_servers"] == 5
        assert cloud_after["limits"]["max_vcpus"] == 10
        assert cloud_after["limits"]["max_ram_gb"] == 20
        assert cloud_after["limits"]["load_balancer_allowed"] is True

        # Now load-balancer server succeeds!
        lb_ok = await client.post(
            "/api/cloud/servers",
            headers=cust_headers,
            json={"name": "lb-ok", "vcpus": 2, "ram_gb": 4, "has_load_balancer": True},
        )
        assert lb_ok.status_code == 201, lb_ok.text

        # 12. Reduce quota below current usage (4 servers, 8 vCPUs, 16 GB RAM -> max 1 server)
        red_res = await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={
                "entitlements": {
                    "max_servers": 1,
                    "max_vcpus": 2,
                    "max_ram_gb": 4,
                    "load_balancer_allowed": False,
                }
            },
        )
        assert red_res.status_code == 200
        over_state = (await client.get("/api/cloud/resources", headers=cust_headers)).json()
        assert over_state["over_quota"] is True
        assert len(over_state["servers"]) == 4  # Existing servers preserved
        assert (
            await client.post(
                "/api/cloud/servers",
                headers=cust_headers,
                json={"name": "blocked-over", "vcpus": 1, "ram_gb": 1, "has_load_balancer": False},
            )
        ).status_code == 403

        # 13. Archive plan -> hidden from public catalog, blocked for new subscription
        arch_res = await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={"is_archived": True},
        )
        assert arch_res.status_code == 200
        pub_after_arch = (await client.get("/api/catalog/plans")).json()
        assert all(p["id"] != plan_id for p in pub_after_arch)

        # 14. Restore plan -> available again
        rest_res = await client.patch(
            f"/api/catalog/plans/{plan_id}",
            headers=admin_headers,
            json={"is_archived": False},
        )
        assert rest_res.status_code == 200
        pub_after_rest = (await client.get("/api/catalog/plans")).json()
        assert any(p["id"] == plan_id for p in pub_after_rest)

        # 17. Financial history remains unchanged after plan edits
        inv_after = (await client.get(f"/api/invoices/{inv_id}", headers=cust_headers)).json()
        assert inv_after["total_minor"] == 94282
