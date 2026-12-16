from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, require_staff_or_admin
from app.core.database import get_db
from app.models import Plan, Subscription, User
from app.models.enums import SubscriptionStatus, UserRole
from app.repositories.user_repository import UserRepository
from app.schemas.subscription import (
    AdminCreateSubscriptionRequest,
    CancelSubscriptionRequest,
    ChangePlanRequest,
    ChangePlanResponse,
    CreateSubscriptionRequest,
    PlanSummaryResponse,
    SubscriptionResponse,
)
from app.services.catalog_service import CatalogError
from app.services.subscription_service import (
    InvalidSubscriptionStateError,
    PlanNotFoundError,
    SubscriptionService,
)
from app.services.subscription_state_machine import IllegalTransitionError

router = APIRouter(prefix="/api/subscriptions", tags=["subscriptions"])


@router.get("/plans", response_model=list[PlanSummaryResponse])
async def list_plans(session: AsyncSession = Depends(get_db)):
    """Lists all active, non-archived subscription plans."""
    stmt = (
        select(Plan)
        .where(Plan.is_active.is_(True), Plan.is_archived.is_(False))
        .order_by(Plan.price_minor.asc())
    )
    res = await session.execute(stmt)
    return res.scalars().all()


@router.get("", dependencies=[Depends(require_staff_or_admin)])
async def list_subscriptions(
    status_filter: SubscriptionStatus | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Subscription)
        .options(selectinload(Subscription.plan), selectinload(Subscription.customer))
        .order_by(Subscription.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    if status_filter is not None:
        stmt = stmt.where(Subscription.status == status_filter)
    subs = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(s.id),
            "customer_id": str(s.customer_id),
            "customer_name": s.customer.name if s.customer else None,
            "plan_id": str(s.plan_id),
            "plan_name": s.plan.name if s.plan else None,
            "plan_code": s.plan.code if s.plan else None,
            "plan_price_minor": s.plan.price_minor if s.plan else 0,
            "agreed_price_minor": s.agreed_price_minor,
            "status": s.status.value,
            "current_period_start": s.current_period_start,
            "current_period_end": s.current_period_end,
            "cancel_at_period_end": s.cancel_at_period_end,
            "created_at": s.created_at,
        }
        for s in subs
    ]


@router.post("", response_model=ChangePlanResponse, status_code=status.HTTP_201_CREATED)
async def create_subscription(
    data: CreateSubscriptionRequest,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Creates a new subscription for the logged-in customer."""
    user_repo = UserRepository(session)
    customer = await user_repo.get_customer_by_user_id(current_user.id)
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer profile not found")

    existing_stmt = (
        select(Subscription)
        .where(
            Subscription.customer_id == customer.id,
            Subscription.status.notin_([SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED]),
        )
        .order_by(Subscription.created_at.desc())
    )
    if (await session.execute(existing_stmt)).scalars().first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already have an active subscription. Use change-plan instead.",
        )

    service = SubscriptionService(session)
    try:
        sub, invoice = await service.subscribe_customer(
            customer.id, data.plan_code, coupon_code=data.coupon_code
        )
        return ChangePlanResponse(subscription=sub, invoice=invoice)
    except PlanNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Plan not found: {e}")
    except CatalogError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/admin/create", response_model=ChangePlanResponse, status_code=status.HTTP_201_CREATED)
async def admin_create_subscription(
    data: AdminCreateSubscriptionRequest,
    session: AsyncSession = Depends(get_db),
    _staff: User = Depends(require_staff_or_admin),
):
    """Staff/Admin endpoint to create a subscription for any customer."""
    service = SubscriptionService(session)
    try:
        sub, invoice = await service.subscribe_customer(
            data.customer_id, data.plan_code, coupon_code=data.coupon_code
        )
        return ChangePlanResponse(subscription=sub, invoice=invoice)
    except PlanNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Plan not found: {e}")
    except CatalogError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/me", response_model=SubscriptionResponse | None)
async def get_my_subscription(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetches the current user's latest subscription."""
    user_repo = UserRepository(session)
    customer = await user_repo.get_customer_by_user_id(current_user.id)
    if not customer:
        return None

    stmt = (
        select(Subscription)
        .options(selectinload(Subscription.plan))
        .where(Subscription.customer_id == customer.id)
        .order_by(Subscription.created_at.desc())
    )
    result = await session.execute(stmt)
    return result.scalars().first()


@router.get("/me/all", response_model=list[SubscriptionResponse])
async def get_my_subscriptions(
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetches all subscriptions belonging to the current customer."""
    customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
    if not customer:
        return []
    stmt = (
        select(Subscription)
        .options(selectinload(Subscription.plan))
        .where(Subscription.customer_id == customer.id)
        .order_by(Subscription.created_at.desc())
    )
    return list((await session.execute(stmt)).scalars().all())


async def _authorize_subscription_access(
    subscription: Subscription | None, current_user: User, session: AsyncSession
) -> Subscription:
    if not subscription:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found")
    if current_user.role not in (UserRole.ADMIN, UserRole.STAFF):
        customer = await UserRepository(session).get_customer_by_user_id(current_user.id)
        if not customer or subscription.customer_id != customer.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access this subscription",
            )
    return subscription


@router.get("/{subscription_id}", response_model=SubscriptionResponse)
async def get_subscription(
    subscription_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = SubscriptionService(session)
    sub = await _authorize_subscription_access(
        await service.get_subscription(subscription_id), current_user, session
    )
    return sub


@router.post("/{subscription_id}/change-plan", response_model=ChangePlanResponse)
async def change_plan(
    subscription_id: UUID,
    data: ChangePlanRequest,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = SubscriptionService(session)
    await _authorize_subscription_access(
        await service.get_subscription(subscription_id), current_user, session
    )
    try:
        updated_sub, invoice = await service.change_plan(
            subscription_id=subscription_id,
            new_plan_code=data.new_plan_code,
            actor_user_id=current_user.id,
        )
        return ChangePlanResponse(subscription=updated_sub, invoice=invoice)
    except PlanNotFoundError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Plan not found: {e}")
    except (InvalidSubscriptionStateError, ValueError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{subscription_id}/pause", response_model=SubscriptionResponse)
async def pause_subscription(
    subscription_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = SubscriptionService(session)
    await _authorize_subscription_access(
        await service.get_subscription(subscription_id), current_user, session
    )
    try:
        return await service.pause_subscription(subscription_id, actor_user_id=current_user.id)
    except IllegalTransitionError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{subscription_id}/resume", response_model=SubscriptionResponse)
async def resume_subscription(
    subscription_id: UUID,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = SubscriptionService(session)
    await _authorize_subscription_access(
        await service.get_subscription(subscription_id), current_user, session
    )
    try:
        return await service.resume_subscription(subscription_id, actor_user_id=current_user.id)
    except IllegalTransitionError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{subscription_id}/cancel", response_model=SubscriptionResponse)
async def cancel_subscription(
    subscription_id: UUID,
    data: CancelSubscriptionRequest | None = None,
    session: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    service = SubscriptionService(session)
    await _authorize_subscription_access(
        await service.get_subscription(subscription_id), current_user, session
    )
    immediate = data.immediate if data is not None else True
    try:
        return await service.cancel_subscription(
            subscription_id, immediate=immediate, actor_user_id=current_user.id
        )
    except (IllegalTransitionError, InvalidSubscriptionStateError) as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
