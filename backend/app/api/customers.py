from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import is_restricted_demo_actor, require_staff_or_admin, seeded_demo_customer_filter
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.models import Customer, Invoice, LedgerEntry, Subscription, User
from app.models.enums import UserRole
from app.models.system import AuditLog

router = APIRouter(
    prefix="/api/customers",
    tags=["customers"],
    dependencies=[Depends(require_staff_or_admin)],
)


class CustomerCreateRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    name: str = Field(min_length=2, max_length=255)
    phone: str | None = None
    company_name: str | None = None
    billing_address: str | None = None
    gstin: str | None = None


class CustomerUpdateRequest(BaseModel):
    name: str | None = None
    phone: str | None = None
    company_name: str | None = None
    billing_address: str | None = None
    gstin: str | None = None
    is_active: bool | None = None


@router.get("")
async def list_customers(
    q: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    stmt = (
        select(Customer)
        .options(selectinload(Customer.user))
        .order_by(Customer.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    if is_restricted_demo_actor(actor):
        stmt = stmt.where(seeded_demo_customer_filter())
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.join(User, Customer.user_id == User.id).where(
            or_(
                Customer.name.ilike(pattern),
                Customer.company_name.ilike(pattern),
                User.email.ilike(pattern),
            )
        )
    customers = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(c.id),
            "user_id": str(c.user_id),
            "email": c.user.email if c.user else None,
            "name": c.name,
            "phone": c.phone,
            "company_name": c.company_name,
            "billing_address": c.billing_address,
            "gstin": c.gstin,
            "is_active": c.is_active,
            "created_at": c.created_at,
        }
        for c in customers
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_customer(
    data: CustomerCreateRequest,
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    existing = (
        await session.execute(select(User).where(User.email == data.email.lower()))
    ).scalar_one_or_none()
    if existing or settings.reserved_account(data.email):
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=data.email.lower(),
        hashed_password=hash_password(data.password),
        role=UserRole.CUSTOMER,
        is_active=True,
    )
    session.add(user)
    await session.flush()

    customer = Customer(
        user_id=user.id,
        name=data.name.strip(),
        phone=data.phone,
        company_name=data.company_name,
        billing_address=data.billing_address,
        gstin=data.gstin,
    )
    session.add(customer)
    await session.flush()

    session.add(
        AuditLog(
            actor_user_id=actor.id,
            action="customer.created",
            entity_type="customer",
            entity_id=str(customer.id),
            details={"email": user.email, "name": customer.name},
        )
    )
    await session.commit()
    return {
        "id": str(customer.id),
        "user_id": str(user.id),
        "email": user.email,
        "name": customer.name,
        "phone": customer.phone,
        "company_name": customer.company_name,
        "is_active": customer.is_active,
    }


@router.get("/{customer_id}")
async def get_customer_detail(
    customer_id: UUID,
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    stmt = (
        select(Customer)
        .options(selectinload(Customer.user))
        .where(Customer.id == customer_id)
    )
    if is_restricted_demo_actor(actor):
        stmt = stmt.where(seeded_demo_customer_filter())
    customer = (await session.execute(stmt)).scalar_one_or_none()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    subs = (
        await session.execute(
            select(Subscription)
            .options(selectinload(Subscription.plan))
            .where(Subscription.customer_id == customer.id)
            .order_by(Subscription.created_at.desc())
        )
    ).scalars().all()

    invoices = (
        await session.execute(
            select(Invoice)
            .where(Invoice.customer_id == customer.id)
            .order_by(Invoice.created_at.desc())
            .limit(20)
        )
    ).scalars().all()

    ledger = (
        await session.execute(
            select(LedgerEntry)
            .where(LedgerEntry.customer_id == customer.id)
            .order_by(LedgerEntry.created_at.desc())
            .limit(20)
        )
    ).scalars().all()

    return {
        "id": str(customer.id),
        "user_id": str(customer.user_id),
        "email": customer.user.email if customer.user else None,
        "name": customer.name,
        "phone": customer.phone,
        "company_name": customer.company_name,
        "billing_address": customer.billing_address,
        "gstin": customer.gstin,
        "is_active": customer.is_active,
        "created_at": customer.created_at,
        "subscriptions": [
            {
                "id": str(s.id),
                "plan_name": s.plan.name if s.plan else None,
                "status": s.status.value,
                "current_period_start": s.current_period_start,
                "current_period_end": s.current_period_end,
            }
            for s in subs
        ],
        "invoices": [
            {
                "id": str(inv.id),
                "number": inv.number,
                "status": inv.status.value,
                "total_minor": inv.total_minor,
                "paid_minor": inv.paid_minor,
                "outstanding_minor": inv.outstanding_minor,
                "created_at": inv.created_at,
            }
            for inv in invoices
        ],
        "ledger": [
            {
                "id": str(le.id),
                "entry_type": le.entry_type.value,
                "amount_minor": le.amount_minor,
                "description": le.description,
                "created_at": le.created_at,
            }
            for le in ledger
        ],
    }


@router.patch("/{customer_id}")
async def update_customer(
    customer_id: UUID,
    data: CustomerUpdateRequest,
    session: AsyncSession = Depends(get_db),
    actor: User = Depends(require_staff_or_admin),
):
    customer = await session.get(Customer, customer_id)
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    updates = data.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(customer, field, val)
    session.add(
        AuditLog(
            actor_user_id=actor.id,
            action="customer.updated",
            entity_type="customer",
            entity_id=str(customer.id),
            details=updates,
        )
    )
    await session.commit()
    return {
        "id": str(customer.id),
        "name": customer.name,
        "phone": customer.phone,
        "company_name": customer.company_name,
        "billing_address": customer.billing_address,
        "gstin": customer.gstin,
        "is_active": customer.is_active,
    }
