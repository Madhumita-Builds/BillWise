import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, enum_type
from app.models.enums import InvoiceStatus, LineItemKind


class Invoice(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "invoices"
    __table_args__ = (
        CheckConstraint("subtotal_minor >= 0", name="ck_invoices_subtotal_non_negative"),
        CheckConstraint("discount_minor >= 0", name="ck_invoices_discount_non_negative"),
        CheckConstraint("tax_minor >= 0", name="ck_invoices_tax_non_negative"),
        CheckConstraint("total_minor >= 0", name="ck_invoices_total_non_negative"),
        CheckConstraint("paid_minor >= 0", name="ck_invoices_paid_non_negative"),
    )

    number: Mapped[str] = mapped_column(String(50), unique=True)  # "INV-2026-000001"
    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("customers.id"), index=True
    )
    subscription_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("subscriptions.id"), index=True
    )
    billing_cycle_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("billing_cycles.id")
    )
    invoice_type: Mapped[str] = mapped_column(String(20), default="subscription")
    status: Mapped[InvoiceStatus] = mapped_column(
        enum_type(InvoiceStatus, "invoice_status"), default=InvoiceStatus.DRAFT, index=True
    )
    currency: Mapped[str] = mapped_column(String(3), default="INR")
    subtotal_minor: Mapped[int] = mapped_column(Integer, default=0)
    discount_minor: Mapped[int] = mapped_column(Integer, default=0)
    tax_rate_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    tax_minor: Mapped[int] = mapped_column(Integer, default=0)
    total_minor: Mapped[int] = mapped_column(Integer, default=0)
    paid_minor: Mapped[int] = mapped_column(Integer, default=0)
    coupon_code: Mapped[str | None] = mapped_column(String(50))
    notes: Mapped[str | None] = mapped_column(Text)
    billing_snapshot: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    issued_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    line_items: Mapped[list["InvoiceLineItem"]] = relationship(
        back_populates="invoice", cascade="all, delete-orphan"
    )
    payments: Mapped[list["Payment"]] = relationship(back_populates="invoice")  # noqa: F821
    refunds: Mapped[list["Refund"]] = relationship(back_populates="invoice")  # noqa: F821

    @property
    def outstanding_minor(self) -> int:
        return max(0, self.total_minor - self.paid_minor)


class InvoiceLineItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "invoice_line_items"

    invoice_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("invoices.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[LineItemKind] = mapped_column(enum_type(LineItemKind, "line_item_kind"))
    description: Mapped[str] = mapped_column(String(255))
    amount_minor: Mapped[int] = mapped_column(Integer)  # signed: credits are negative

    invoice: Mapped["Invoice"] = relationship(back_populates="line_items")
