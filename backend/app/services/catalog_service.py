import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Coupon, Plan, Product, TaxConfiguration
from app.models.enums import DiscountKind


class CatalogError(Exception):
    pass


def compute_tax_minor(taxable_minor: int, rate_percent: Decimal) -> int:
    """Exact Decimal-based tax calculation rounded half-up to integer paise."""
    if taxable_minor <= 0 or rate_percent <= 0:
        return 0
    tax = (Decimal(taxable_minor) * rate_percent / Decimal("100")).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    return int(tax)


def compute_discount_minor(
    subtotal_minor: int, kind: DiscountKind, value: Decimal
) -> int:
    """Exact Decimal-based discount calculation capped at subtotal_minor."""
    if subtotal_minor <= 0 or value <= 0:
        return 0
    if kind == DiscountKind.PERCENT:
        disc = (Decimal(subtotal_minor) * value / Decimal("100")).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        return min(subtotal_minor, int(disc))
    return min(subtotal_minor, int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP)))


class CatalogService:
    """Manages products, plans, tax configurations, and coupons."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_default_tax_rate(self) -> Decimal:
        stmt = select(TaxConfiguration).where(
            TaxConfiguration.is_active.is_(True),
            TaxConfiguration.is_default.is_(True),
        )
        tax = (await self.session.execute(stmt)).scalar_one_or_none()
        return tax.rate_percent if tax else Decimal("18.00")

    async def validate_and_apply_coupon(
        self,
        code: str,
        subtotal_minor: int,
        plan_id: uuid.UUID | None = None,
        increment_usage: bool = False,
    ) -> tuple[Coupon, int]:
        stmt = select(Coupon).where(Coupon.code == code.strip().upper())
        coupon = (await self.session.execute(stmt)).scalar_one_or_none()
        if not coupon or not coupon.is_active:
            raise CatalogError(f"Coupon '{code}' is invalid or inactive")
        now = datetime.now(timezone.utc)
        if coupon.expires_at and coupon.expires_at <= now:
            raise CatalogError(f"Coupon '{code}' has expired")
        if coupon.max_uses is not None and coupon.used_count >= coupon.max_uses:
            raise CatalogError(f"Coupon '{code}' has reached its usage limit")
        if coupon.plan_id is not None and plan_id != coupon.plan_id:
            raise CatalogError(f"Coupon '{code}' is not valid for this plan")

        discount_minor = compute_discount_minor(
            subtotal_minor, coupon.discount_kind, coupon.discount_value
        )
        if increment_usage:
            coupon.used_count += 1
        return coupon, discount_minor

    async def list_products(self, include_inactive: bool = False) -> list[Product]:
        stmt = select(Product).order_by(Product.created_at.asc())
        if not include_inactive:
            stmt = stmt.where(Product.is_active.is_(True))
        return list((await self.session.execute(stmt)).scalars().all())

    async def list_plans(self, include_archived: bool = False) -> list[Plan]:
        stmt = select(Plan).order_by(Plan.price_minor.asc())
        if not include_archived:
            stmt = stmt.where(Plan.is_archived.is_(False), Plan.is_active.is_(True))
        return list((await self.session.execute(stmt)).scalars().all())
