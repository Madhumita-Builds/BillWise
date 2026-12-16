from datetime import datetime, timezone
from uuid import UUID

from dateutil.relativedelta import relativedelta
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import (
    is_restricted_demo_actor,
    require_admin,
    require_staff_or_admin,
    seeded_demo_customer_filter,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.jobs.dunning import process_dunning_retries
from app.jobs.renewals import mark_overdue_invoices, process_due_renewals
from app.models import Customer, Invoice, Payment, Plan, Refund, Subscription, User
from app.models.enums import (
    BillingInterval,
    InvoiceStatus,
    PaymentStatus,
    RefundStatus,
    SubscriptionStatus,
    UserRole,
)
from app.models.system import AuditLog, BillingEvent, Notification

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])
staff_router = APIRouter(
    prefix="/api/staff", tags=["staff"], dependencies=[Depends(require_staff_or_admin)]
)


class CreateStaffRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    role: UserRole = UserRole.STAFF


class UpdateStaffRequest(BaseModel):
    is_active: bool | None = None
    role: UserRole | None = None


def contracted_price(subscription: Subscription, plan: Plan) -> int:
    if subscription.agreed_price_minor is not None:
        return subscription.agreed_price_minor
    return plan.price_minor


async def _compute_metrics(session: AsyncSession) -> dict:
    total_subs = (await session.execute(select(func.count(Subscription.id)))).scalar() or 0
    active_subs = (
        await session.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == SubscriptionStatus.ACTIVE
            )
        )
    ).scalar() or 0
    past_due_subs = (
        await session.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == SubscriptionStatus.PAST_DUE
            )
        )
    ).scalar() or 0
    suspended_subs = (
        await session.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == SubscriptionStatus.SUSPENDED
            )
        )
    ).scalar() or 0
    cancelled_subs = (
        await session.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == SubscriptionStatus.CANCELLED
            )
        )
    ).scalar() or 0
    paused_subs = (
        await session.execute(
            select(func.count(Subscription.id)).where(
                Subscription.status == SubscriptionStatus.PAUSED
            )
        )
    ).scalar() or 0

    total_invoices = (await session.execute(select(func.count(Invoice.id)))).scalar() or 0
    overdue_invoices = (
        await session.execute(
            select(func.count(Invoice.id)).where(Invoice.status == InvoiceStatus.OVERDUE)
        )
    ).scalar() or 0

    gross_collected_rev = (
        await session.execute(
            select(func.coalesce(func.sum(Payment.amount_minor), 0)).where(
                Payment.status.in_([PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED])
            )
        )
    ).scalar() or 0
    refunded_rev = (
        await session.execute(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.status == RefundStatus.SUCCEEDED
            )
        )
    ).scalar() or 0
    net_collected_rev = max(0, gross_collected_rev - refunded_rev)
    invoiced_rev = (
        await session.execute(
            select(func.coalesce(func.sum(Invoice.total_minor), 0)).where(
                Invoice.status != InvoiceStatus.VOID
            )
        )
    ).scalar() or 0
    outstanding_rev = (
        await session.execute(
            select(func.coalesce(func.sum(Invoice.total_minor - Invoice.paid_minor), 0)).where(
                Invoice.status.in_(
                    [InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE]
                )
            )
        )
    ).scalar() or 0
    failed_payments = (
        await session.execute(
            select(func.count(Payment.id)).where(Payment.status == PaymentStatus.FAILED)
        )
    ).scalar() or 0
    total_customers = (await session.execute(select(func.count(Customer.id)))).scalar() or 0

    return {
        "total_subscriptions": total_subs,
        "active_subscriptions": active_subs,
        "past_due_subscriptions": past_due_subs,
        "suspended_subscriptions": suspended_subs,
        "cancelled_subscriptions": cancelled_subs,
        "paused_subscriptions": paused_subs,
        "total_invoices": total_invoices,
        "overdue_invoices": overdue_invoices,
        "failed_payments": failed_payments,
        "total_customers": total_customers,
        "gross_collected_minor": gross_collected_rev,
        "refunded_minor": refunded_rev,
        "net_collected_minor": net_collected_rev,
        "total_revenue_minor": net_collected_rev,
        "invoiced_revenue_minor": invoiced_rev,
        "outstanding_minor": max(0, outstanding_rev),
    }


@staff_router.get("/overview")
async def get_staff_overview(session: AsyncSession = Depends(get_db)):
    """Operational metrics for Staff and Admin dashboards."""
    return await _compute_metrics(session)


@router.get("/metrics")
async def get_admin_metrics(session: AsyncSession = Depends(get_db)):
    """Aggregates high-level financial & subscription health metrics."""
    return await _compute_metrics(session)


@router.get("/subscriptions")
async def list_all_subscriptions(
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
):
    """Lists recent subscriptions across all tenants."""
    stmt = (
        select(Subscription)
        .options(selectinload(Subscription.plan), selectinload(Subscription.customer))
        .order_by(Subscription.created_at.desc())
        .limit(50)
    )
    if is_restricted_demo_actor(actor):
        stmt = stmt.where(
            Subscription.customer_id.in_(select(Customer.id).where(seeded_demo_customer_filter()))
        )
    result = await session.execute(stmt)
    subs = result.scalars().all()
    return [
        {
            "id": str(s.id),
            "customer_id": str(s.customer_id),
            "customer_name": s.customer.name if s.customer else "Unknown",
            "plan_name": s.plan.name if s.plan else "Unknown",
            "billing_interval": s.plan.billing_interval.value,
            "plan_price_minor": contracted_price(s, s.plan) if s.plan else 0,
            "status": s.status.value,
            "current_period_start": s.current_period_start,
            "current_period_end": s.current_period_end,
            "created_at": s.created_at,
        }
        for s in subs
    ]


@router.get("/audit-logs")
async def list_audit_logs(
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
):
    """Lists recent audit events (dunning transitions, plan changes, etc.)."""
    stmt = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50)
    if is_restricted_demo_actor(actor):
        seeded_user_ids = select(User.id).where(
            or_(
                func.lower(User.email).in_(settings.demo_email_set),
                User.email.ilike("%.example"),
            )
        )
        stmt = stmt.where(
            or_(AuditLog.actor_user_id.is_(None), AuditLog.actor_user_id.in_(seeded_user_ids))
        )
    result = await session.execute(stmt)
    logs = result.scalars().all()
    return [
        {
            "id": str(log.id),
            "actor_user_id": str(log.actor_user_id) if log.actor_user_id else None,
            "action": log.action,
            "entity_type": log.entity_type,
            "entity_id": log.entity_id,
            "details": log.details,
            "created_at": log.created_at,
        }
        for log in logs
    ]


@router.get("/billing-events")
async def list_billing_events(session: AsyncSession = Depends(get_db)):
    stmt = select(BillingEvent).order_by(BillingEvent.created_at.desc()).limit(50)
    events = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(e.id),
            "event_type": e.event_type,
            "subscription_id": str(e.subscription_id) if e.subscription_id else None,
            "invoice_id": str(e.invoice_id) if e.invoice_id else None,
            "status": e.status,
            "payload": e.payload,
            "error_message": e.error_message,
            "created_at": e.created_at,
        }
        for e in events
    ]


@router.get("/notifications")
async def list_notifications(session: AsyncSession = Depends(get_db)):
    stmt = select(Notification).order_by(Notification.created_at.desc()).limit(50)
    items = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(n.id),
            "recipient_email": n.recipient_email,
            "subject": n.subject,
            "event_type": n.event_type,
            "status": n.status.value,
            "details": {},  # Never serialize historical notification payloads.
            "created_at": n.created_at,
        }
        for n in items
    ]


@router.get("/staff")
async def list_staff_and_admins(session: AsyncSession = Depends(get_db)):
    stmt = (
        select(User)
        .where(User.role.in_([UserRole.ADMIN, UserRole.STAFF]))
        .order_by(User.created_at.desc())
    )
    users = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(u.id),
            "email": u.email,
            "role": u.role.value,
            "is_active": u.is_active,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.post("/staff", status_code=status.HTTP_201_CREATED)
async def create_staff_user(
    data: CreateStaffRequest,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if data.role == UserRole.CUSTOMER:
        raise HTTPException(status_code=400, detail="Use /api/customers to create customer accounts")
    existing = (
        await session.execute(select(User).where(User.email == data.email.lower()))
    ).scalar_one_or_none()
    if existing or settings.reserved_account(data.email):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        role=data.role,
        is_active=True,
    )
    session.add(user)
    await session.flush()
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="staff.created",
            entity_type="user",
            entity_id=str(user.id),
            details={"email": user.email, "role": user.role.value},
        )
    )
    await session.commit()
    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "is_active": user.is_active,
    }


@router.patch("/staff/{user_id}")
async def update_staff_user(
    user_id: UUID,
    data: UpdateStaffRequest,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    updates = data.model_dump(exclude_unset=True)

    if settings.reserved_account(user.email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Shared demo accounts cannot be disabled or modified in demo mode.",
        )

    is_disabling_or_demoting_admin = user.role == UserRole.ADMIN and (
        updates.get("is_active") is False
        or (updates.get("role") is not None and updates.get("role") != UserRole.ADMIN)
    )
    if is_disabling_or_demoting_admin:
        active_admin_count = (
            await session.execute(
                select(func.count(User.id)).where(
                    User.role == UserRole.ADMIN,
                    User.is_active.is_(True),
                )
            )
        ).scalar() or 0
        if active_admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot disable or demote the last active administrator.",
            )

    for k, v in updates.items():
        setattr(user, k, v)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="staff.updated",
            entity_type="user",
            entity_id=str(user.id),
            details={k: (v.value if hasattr(v, "value") else v) for k, v in updates.items()},
        )
    )
    await session.commit()
    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "is_active": user.is_active,
    }


@router.post("/trigger-renewals")
async def trigger_renewals_job():
    """Manually triggers the background subscription renewal scanner."""
    renewed = await process_due_renewals()
    return {"message": "Renewal scan completed", "renewed_count": renewed}


@router.post("/trigger-dunning")
async def trigger_dunning_job():
    """Manually triggers the automated dunning retry worker."""
    retried = await process_dunning_retries(simulate_success=True)
    return {"message": "Dunning retry scan completed", "retried_count": retried}


@router.post("/trigger-overdue")
async def trigger_overdue_job():
    """Manually marks past-due invoices as OVERDUE."""
    count = await mark_overdue_invoices()
    return {"message": "Overdue check completed", "overdue_count": count}


@router.get("/analytics")
async def get_admin_analytics(
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_admin),
):
    """Comprehensive financial analytics, plan breakdowns, and billing schedule for Chart.js & Calendar."""
    active_subs_stmt = (
        select(Subscription, Plan)
        .join(Plan, Subscription.plan_id == Plan.id)
        .where(Subscription.status == SubscriptionStatus.ACTIVE)
    )
    active_pairs = (await session.execute(active_subs_stmt)).all()
    # Annualize first to avoid truncating each annual contract separately.
    arr_minor = sum(
        contracted_price(sub, plan) * (1 if plan.billing_interval == BillingInterval.YEARLY else 12)
        for sub, plan in active_pairs
    )
    mrr_minor = (arr_minor + 6) // 12  # Round once to nearest paise, half up.

    plan_dist_stmt = (
        select(Plan.name, func.count(Subscription.id))
        .select_from(Plan)
        .outerjoin(Subscription, Plan.id == Subscription.plan_id)
        .group_by(Plan.name)
    )
    plan_distribution = [
        {"plan_name": row[0], "count": row[1]}
        for row in (await session.execute(plan_dist_stmt)).all()
    ]

    status_dist_stmt = select(Subscription.status, func.count(Subscription.id)).group_by(
        Subscription.status
    )
    status_distribution = [
        {"status": row[0].value if hasattr(row[0], "value") else str(row[0]), "count": row[1]}
        for row in (await session.execute(status_dist_stmt)).all()
    ]

    cal_stmt = (
        select(Subscription)
        .options(
            selectinload(Subscription.plan),
            selectinload(Subscription.customer).selectinload(Customer.user),
        )
        .where(Subscription.status.in_([SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE]))
        .order_by(Subscription.current_period_end.asc())
        .limit(30)
    )
    if is_restricted_demo_actor(actor):
        cal_stmt = cal_stmt.where(
            Subscription.customer_id.in_(select(Customer.id).where(seeded_demo_customer_filter()))
        )
    calendar_events = [
        {
            "id": str(s.id),
            "customer_name": s.customer.name if s.customer else "Unknown",
            "customer_email": s.customer.user.email if s.customer and s.customer.user else "Unknown",
            "plan_name": s.plan.name if s.plan else "Unknown",
            "renewal_date": s.current_period_end,
            "renewal_amount_minor": contracted_price(s, s.plan) if s.plan else 0,
            "status": s.status.value,
        }
        for s in (await session.execute(cal_stmt)).scalars().all()
    ]

    # Real 6-month collected & invoiced revenue trend
    now = datetime.now(timezone.utc)
    revenue_trend = []
    for i in range(5, -1, -1):
        month_start = (now.replace(day=1, hour=0, minute=0, second=0, microsecond=0) - relativedelta(months=i)).replace(day=1)
        if month_start.month == 12:
            month_end = month_start.replace(year=month_start.year + 1, month=1)
        else:
            month_end = month_start.replace(month=month_start.month + 1)

        collected_m = (
            await session.execute(
                select(func.coalesce(func.sum(Payment.amount_minor), 0)).where(
                    Payment.status.in_([PaymentStatus.SUCCEEDED, PaymentStatus.REFUNDED]),
                    Payment.created_at >= month_start,
                    Payment.created_at < month_end,
                )
            )
        ).scalar() or 0
        refunded_m = await session.scalar(
            select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                Refund.status == RefundStatus.SUCCEEDED,
                Refund.created_at >= month_start,
                Refund.created_at < month_end,
            )
        )
        invoiced_m = (
            await session.execute(
                select(func.coalesce(func.sum(Invoice.total_minor), 0)).where(
                    Invoice.status != InvoiceStatus.VOID,
                    Invoice.created_at >= month_start,
                    Invoice.created_at < month_end,
                )
            )
        ).scalar() or 0
        revenue_trend.append(
            {
                "month": month_start.strftime("%b %Y"),
                "collected_minor": collected_m - refunded_m,
                "invoiced_minor": invoiced_m,
            }
        )

    top_cust_stmt = (
        select(Customer.name, func.coalesce(func.sum(Invoice.paid_minor), 0).label("paid_total"))
        .join(Invoice, Invoice.customer_id == Customer.id)
        .group_by(Customer.id, Customer.name)
        .order_by(func.sum(Invoice.paid_minor).desc())
        .limit(5)
    )
    if is_restricted_demo_actor(actor):
        top_cust_stmt = top_cust_stmt.where(seeded_demo_customer_filter())
    top_customers = [
        {"customer_name": row[0], "paid_minor": row[1]}
        for row in (await session.execute(top_cust_stmt)).all()
    ]

    metrics = await _compute_metrics(session)
    total_subs = metrics["total_subscriptions"]
    cancelled_subs = metrics["cancelled_subscriptions"]
    non_cancelled_ratio = round(((total_subs - cancelled_subs) / total_subs) * 100, 1) if total_subs > 0 else 100.0

    return {
        "mrr_minor": mrr_minor,
        "arr_minor": arr_minor,
        "non_cancelled_ratio_percent": non_cancelled_ratio,
        "renewal_rate_percent": non_cancelled_ratio,
        "metrics": metrics,
        "plan_distribution": plan_distribution,
        "status_distribution": status_distribution,
        "revenue_trend": revenue_trend,
        "billing_calendar": calendar_events,
        "top_customers": top_customers,
    }
