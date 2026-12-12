from datetime import datetime
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_admin, require_staff_or_admin
from app.core.database import get_db
from app.models import Coupon, Plan, Product, TaxConfiguration, User
from app.models.enums import BillingInterval, DiscountKind
from app.models.system import AuditLog
from app.services.catalog_service import CatalogError, CatalogService

router = APIRouter(prefix="/api/catalog", tags=["catalog"])


class ProductCreate(BaseModel):
    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=150)
    description: str | None = None


class ProductUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    is_active: bool | None = None


class PlanCreate(BaseModel):
    product_id: UUID | None = None
    code: str = Field(min_length=2, max_length=50)
    name: str = Field(min_length=2, max_length=100)
    description: str | None = None
    features: list[str] | dict | None = None
    price_minor: int = Field(ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    billing_interval: BillingInterval = BillingInterval.MONTHLY
    trial_days: int = Field(default=0, ge=0)


class PlanUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    features: list[str] | dict | None = None
    price_minor: int | None = Field(default=None, ge=0)
    is_active: bool | None = None
    is_archived: bool | None = None


class TaxCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    rate_percent: Decimal = Field(ge=0, le=100)
    is_default: bool = False


class CouponCreate(BaseModel):
    code: str = Field(min_length=2, max_length=50)
    description: str | None = None
    discount_kind: DiscountKind = DiscountKind.PERCENT
    discount_value: Decimal = Field(gt=0)
    plan_id: UUID | None = None
    max_uses: int | None = Field(default=None, ge=1)
    expires_at: datetime | None = None


class CouponValidateRequest(BaseModel):
    code: str
    subtotal_minor: int = Field(ge=0)
    plan_id: UUID | None = None


@router.get("/products")
async def list_products(
    include_inactive: bool = False,
    session: AsyncSession = Depends(get_db),
):
    service = CatalogService(session)
    products = await service.list_products(include_inactive=include_inactive)
    return [
        {
            "id": str(p.id),
            "code": p.code,
            "name": p.name,
            "description": p.description,
            "is_active": p.is_active,
            "created_at": p.created_at,
        }
        for p in products
    ]


@router.post("/products", status_code=status.HTTP_201_CREATED)
async def create_product(
    data: ProductCreate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    existing = (
        await session.execute(select(Product).where(Product.code == data.code.lower()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Product code already exists")
    product = Product(
        code=data.code.lower().strip(),
        name=data.name.strip(),
        description=data.description,
    )
    session.add(product)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="product.created",
            entity_type="product",
            entity_id=product.code,
            details={"name": product.name},
        )
    )
    await session.commit()
    await session.refresh(product)
    return {
        "id": str(product.id),
        "code": product.code,
        "name": product.name,
        "description": product.description,
        "is_active": product.is_active,
    }


@router.patch("/products/{product_id}")
async def update_product(
    product_id: UUID,
    data: ProductUpdate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    product = await session.get(Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    for field, val in data.model_dump(exclude_unset=True).items():
        setattr(product, field, val)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="product.updated",
            entity_type="product",
            entity_id=str(product.id),
            details=data.model_dump(exclude_unset=True),
        )
    )
    await session.commit()
    return {
        "id": str(product.id),
        "code": product.code,
        "name": product.name,
        "description": product.description,
        "is_active": product.is_active,
    }


@router.get("/plans")
async def list_plans(
    include_archived: bool = False,
    interval: BillingInterval | None = Query(default=None),
    product_id: UUID | None = Query(default=None),
    session: AsyncSession = Depends(get_db),
):
    stmt = select(Plan).order_by(Plan.price_minor.asc())
    if not include_archived:
        stmt = stmt.where(Plan.is_archived.is_(False), Plan.is_active.is_(True))
    if interval is not None:
        stmt = stmt.where(Plan.billing_interval == interval)
    if product_id is not None:
        stmt = stmt.where(Plan.product_id == product_id)
    plans = (await session.execute(stmt)).scalars().all()
    return [
        {
            "id": str(pl.id),
            "product_id": str(pl.product_id) if pl.product_id else None,
            "code": pl.code,
            "name": pl.name,
            "description": pl.description,
            "features": pl.features,
            "price_minor": pl.price_minor,
            "currency": pl.currency,
            "billing_interval": pl.billing_interval.value,
            "trial_days": pl.trial_days,
            "is_active": pl.is_active,
            "is_archived": pl.is_archived,
        }
        for pl in plans
    ]


@router.post("/plans", status_code=status.HTTP_201_CREATED)
async def create_plan(
    data: PlanCreate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    existing = (
        await session.execute(select(Plan).where(Plan.code == data.code.lower()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Plan code already exists")
    plan = Plan(
        product_id=data.product_id,
        code=data.code.lower().strip(),
        name=data.name.strip(),
        description=data.description,
        features=data.features,
        price_minor=data.price_minor,
        currency=data.currency.upper(),
        billing_interval=data.billing_interval,
        trial_days=data.trial_days,
    )
    session.add(plan)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="plan.created",
            entity_type="plan",
            entity_id=plan.code,
            details={"name": plan.name, "price_minor": plan.price_minor},
        )
    )
    await session.commit()
    await session.refresh(plan)
    return {
        "id": str(plan.id),
        "code": plan.code,
        "name": plan.name,
        "price_minor": plan.price_minor,
        "billing_interval": plan.billing_interval.value,
        "is_active": plan.is_active,
    }


@router.patch("/plans/{plan_id}")
async def update_plan(
    plan_id: UUID,
    data: PlanUpdate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    plan = await session.get(Plan, plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    updates = data.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(plan, field, val)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="plan.updated",
            entity_type="plan",
            entity_id=str(plan.id),
            details=updates,
        )
    )
    await session.commit()
    return {
        "id": str(plan.id),
        "code": plan.code,
        "name": plan.name,
        "price_minor": plan.price_minor,
        "is_active": plan.is_active,
        "is_archived": plan.is_archived,
    }


@router.get("/taxes", dependencies=[Depends(require_staff_or_admin)])
async def list_taxes(session: AsyncSession = Depends(get_db)):
    taxes = (await session.execute(select(TaxConfiguration).order_by(TaxConfiguration.name))).scalars().all()
    return [
        {
            "id": str(t.id),
            "name": t.name,
            "rate_percent": float(t.rate_percent),
            "is_default": t.is_default,
            "is_active": t.is_active,
        }
        for t in taxes
    ]


@router.post("/taxes", status_code=status.HTTP_201_CREATED)
async def create_tax(
    data: TaxCreate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    if data.is_default:
        existing_defaults = (
            await session.execute(select(TaxConfiguration).where(TaxConfiguration.is_default.is_(True)))
        ).scalars().all()
        for t in existing_defaults:
            t.is_default = False

    tax = TaxConfiguration(
        name=data.name.strip(),
        rate_percent=data.rate_percent,
        is_default=data.is_default,
    )
    session.add(tax)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="tax.created",
            entity_type="tax_configuration",
            entity_id=tax.name,
            details={"rate_percent": float(tax.rate_percent), "is_default": tax.is_default},
        )
    )
    await session.commit()
    await session.refresh(tax)
    return {
        "id": str(tax.id),
        "name": tax.name,
        "rate_percent": float(tax.rate_percent),
        "is_default": tax.is_default,
        "is_active": tax.is_active,
    }


@router.get("/coupons", dependencies=[Depends(require_staff_or_admin)])
async def list_coupons(session: AsyncSession = Depends(get_db)):
    coupons = (await session.execute(select(Coupon).order_by(Coupon.created_at.desc()))).scalars().all()
    return [
        {
            "id": str(c.id),
            "code": c.code,
            "description": c.description,
            "discount_kind": c.discount_kind.value,
            "discount_value": float(c.discount_value),
            "plan_id": str(c.plan_id) if c.plan_id else None,
            "max_uses": c.max_uses,
            "used_count": c.used_count,
            "expires_at": c.expires_at,
            "is_active": c.is_active,
        }
        for c in coupons
    ]


@router.post("/coupons", status_code=status.HTTP_201_CREATED)
async def create_coupon(
    data: CouponCreate,
    session: AsyncSession = Depends(get_db),
    admin: User = Depends(require_admin),
):
    code = data.code.strip().upper()
    existing = (await session.execute(select(Coupon).where(Coupon.code == code))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=400, detail="Coupon code already exists")
    coupon = Coupon(
        code=code,
        description=data.description,
        discount_kind=data.discount_kind,
        discount_value=data.discount_value,
        plan_id=data.plan_id,
        max_uses=data.max_uses,
        expires_at=data.expires_at,
    )
    session.add(coupon)
    session.add(
        AuditLog(
            actor_user_id=admin.id,
            action="coupon.created",
            entity_type="coupon",
            entity_id=coupon.code,
            details={"kind": coupon.discount_kind.value, "value": float(coupon.discount_value)},
        )
    )
    await session.commit()
    await session.refresh(coupon)
    return {
        "id": str(coupon.id),
        "code": coupon.code,
        "discount_kind": coupon.discount_kind.value,
        "discount_value": float(coupon.discount_value),
        "is_active": coupon.is_active,
    }


@router.post("/coupons/validate", dependencies=[Depends(get_current_user)])
async def validate_coupon(
    data: CouponValidateRequest,
    session: AsyncSession = Depends(get_db),
):
    service = CatalogService(session)
    try:
        coupon, discount_minor = await service.validate_and_apply_coupon(
            data.code, data.subtotal_minor, plan_id=data.plan_id, increment_usage=False
        )
        return {
            "valid": True,
            "code": coupon.code,
            "discount_kind": coupon.discount_kind.value,
            "discount_minor": discount_minor,
        }
    except CatalogError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
