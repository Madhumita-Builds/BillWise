import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type
from app.models.enums import DiscountKind


class TaxConfiguration(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "tax_configurations"
    __table_args__ = (
        CheckConstraint("rate_percent >= 0 AND rate_percent <= 100", name="ck_tax_rate_range"),
    )

    name: Mapped[str] = mapped_column(String(80), unique=True)
    rate_percent: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("18.00"))
    is_default: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Coupon(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "coupons"
    __table_args__ = (
        CheckConstraint("discount_value > 0", name="ck_coupon_value_positive"),
        CheckConstraint("used_count >= 0", name="ck_coupon_used_non_negative"),
    )

    code: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    description: Mapped[str | None] = mapped_column(String(255))
    discount_kind: Mapped[DiscountKind] = mapped_column(
        enum_type(DiscountKind, "discount_kind"), default=DiscountKind.PERCENT
    )
    # For PERCENT: percentage (e.g. 15.00 = 15%); for FIXED: amount in minor units (paise)
    discount_value: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    plan_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("plans.id", ondelete="SET NULL"), index=True
    )
    max_uses: Mapped[int | None] = mapped_column(Integer)
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
