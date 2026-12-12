"""upgrade platform schema with products, ledger, coupons, taxes, refunds, staff role

Revision ID: d8f1a2b3c4e5
Revises: c4d8e2f1a903
Create Date: 2026-12-12 15:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d8f1a2b3c4e5"
down_revision: Union[str, None] = "c4d8e2f1a903"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Extend existing PostgreSQL enums safely outside transaction
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'staff'")
        op.execute("ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'paused'")
        op.execute("ALTER TYPE subscription_status ADD VALUE IF NOT EXISTS 'expired'")
        op.execute("ALTER TYPE invoice_status ADD VALUE IF NOT EXISTS 'partially_paid'")
        op.execute("ALTER TYPE invoice_status ADD VALUE IF NOT EXISTS 'overdue'")
        op.execute("ALTER TYPE line_item_kind ADD VALUE IF NOT EXISTS 'discount'")
        op.execute("ALTER TYPE line_item_kind ADD VALUE IF NOT EXISTS 'tax'")
        op.execute("ALTER TYPE line_item_kind ADD VALUE IF NOT EXISTS 'one_time'")
        op.execute("ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'refunded'")

    # 2. New tables
    op.create_table(
        "products",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_products_code"), "products", ["code"], unique=True)

    op.create_table(
        "tax_configurations",
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("rate_percent", sa.Numeric(precision=5, scale=2), nullable=False),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("rate_percent >= 0 AND rate_percent <= 100", name="ck_tax_rate_range"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name"),
    )

    op.create_table(
        "coupons",
        sa.Column("code", sa.String(length=50), nullable=False),
        sa.Column("description", sa.String(length=255), nullable=True),
        sa.Column("discount_kind", sa.Enum("fixed", "percent", name="discount_kind"), nullable=False),
        sa.Column("discount_value", sa.Numeric(precision=12, scale=2), nullable=False),
        sa.Column("plan_id", sa.Uuid(), nullable=True),
        sa.Column("max_uses", sa.Integer(), nullable=True),
        sa.Column("used_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("discount_value > 0", name="ck_coupon_value_positive"),
        sa.CheckConstraint("used_count >= 0", name="ck_coupon_used_non_negative"),
        sa.ForeignKeyConstraint(["plan_id"], ["plans.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_coupons_code"), "coupons", ["code"], unique=True)
    op.create_index(op.f("ix_coupons_plan_id"), "coupons", ["plan_id"], unique=False)

    op.create_table(
        "ledger_entries",
        sa.Column("customer_id", sa.Uuid(), nullable=False),
        sa.Column("invoice_id", sa.Uuid(), nullable=True),
        sa.Column(
            "entry_type",
            sa.Enum(
                "invoice_created",
                "payment_success",
                "payment_failure",
                "refund",
                "credit_adjustment",
                "subscription_renewal",
                name="ledger_entry_type",
            ),
            nullable=False,
        ),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="INR", nullable=False),
        sa.Column("reference_id", sa.String(length=255), nullable=False),
        sa.Column("description", sa.String(length=1024), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"]),
        sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ledger_entries_customer_id"), "ledger_entries", ["customer_id"], unique=False)
    op.create_index(op.f("ix_ledger_entries_entry_type"), "ledger_entries", ["entry_type"], unique=False)
    op.create_index(op.f("ix_ledger_entries_invoice_id"), "ledger_entries", ["invoice_id"], unique=False)
    op.create_index(op.f("ix_ledger_entries_reference_id"), "ledger_entries", ["reference_id"], unique=False)

    op.create_table(
        "refunds",
        sa.Column("payment_id", sa.Uuid(), nullable=False),
        sa.Column("invoice_id", sa.Uuid(), nullable=False),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), server_default="INR", nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("status", sa.Enum("pending", "succeeded", "failed", name="refund_status"), nullable=False),
        sa.Column("gateway_refund_id", sa.String(length=100), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("amount_minor > 0", name="ck_refunds_amount_positive"),
        sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"]),
        sa.ForeignKeyConstraint(["payment_id"], ["payments.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("gateway_refund_id"),
    )
    op.create_index(op.f("ix_refunds_invoice_id"), "refunds", ["invoice_id"], unique=False)
    op.create_index(op.f("ix_refunds_payment_id"), "refunds", ["payment_id"], unique=False)

    op.create_table(
        "billing_events",
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column("subscription_id", sa.Uuid(), nullable=True),
        sa.Column("invoice_id", sa.Uuid(), nullable=True),
        sa.Column("status", sa.String(length=30), server_default="succeeded", nullable=False),
        sa.Column("payload", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["invoice_id"], ["invoices.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["subscription_id"], ["subscriptions.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_billing_events_event_type"), "billing_events", ["event_type"], unique=False)
    op.create_index(op.f("ix_billing_events_invoice_id"), "billing_events", ["invoice_id"], unique=False)
    op.create_index(op.f("ix_billing_events_subscription_id"), "billing_events", ["subscription_id"], unique=False)

    op.create_table(
        "notifications",
        sa.Column("recipient_email", sa.String(length=255), nullable=False),
        sa.Column("subject", sa.String(length=255), nullable=False),
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column("status", sa.Enum("pending", "sent", "mocked", "failed", name="notification_status"), nullable=False),
        sa.Column("details", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_notifications_event_type"), "notifications", ["event_type"], unique=False)
    op.create_index(op.f("ix_notifications_recipient_email"), "notifications", ["recipient_email"], unique=False)

    # 3. Alter existing tables
    op.add_column("customers", sa.Column("company_name", sa.String(length=255), nullable=True))
    op.add_column("customers", sa.Column("billing_address", sa.Text(), nullable=True))
    op.add_column("customers", sa.Column("gstin", sa.String(length=32), nullable=True))
    op.add_column("customers", sa.Column("is_active", sa.Boolean(), server_default=sa.text("true"), nullable=False))

    op.add_column("plans", sa.Column("product_id", sa.Uuid(), nullable=True))
    op.add_column("plans", sa.Column("description", sa.Text(), nullable=True))
    op.add_column("plans", sa.Column("features", sa.JSON(), nullable=True))
    op.add_column("plans", sa.Column("is_archived", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.create_index(op.f("ix_plans_product_id"), "plans", ["product_id"], unique=False)
    op.create_foreign_key("fk_plans_product_id", "plans", "products", ["product_id"], ["id"], ondelete="SET NULL")

    op.add_column("subscriptions", sa.Column("paused_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("subscriptions", sa.Column("resumed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("subscriptions", sa.Column("expired_at", sa.DateTime(timezone=True), nullable=True))

    # Deduplicate any pre-existing duplicate active (customer_id, plan_id) rows
    # by keeping the newest one and marking older duplicates as cancelled.
    op.execute(
        """
        WITH ranked AS (
            SELECT id,
                   ROW_NUMBER() OVER (
                       PARTITION BY customer_id, plan_id
                       ORDER BY created_at DESC, id DESC
                   ) AS rn
            FROM subscriptions
            WHERE status = 'active'
        )
        UPDATE subscriptions
        SET status = 'cancelled',
            cancelled_at = COALESCE(cancelled_at, now())
        WHERE id IN (SELECT id FROM ranked WHERE rn > 1)
        """
    )

    op.create_index(
        "ix_subscriptions_unique_active_per_customer_plan",
        "subscriptions",
        ["customer_id", "plan_id"],
        unique=True,
        postgresql_where=sa.text("status = 'active'"),
    )

    op.alter_column("invoices", "subscription_id", existing_type=sa.Uuid(), nullable=True)
    op.add_column("invoices", sa.Column("invoice_type", sa.String(length=20), server_default="subscription", nullable=False))
    op.add_column("invoices", sa.Column("discount_minor", sa.Integer(), server_default="0", nullable=False))
    op.add_column("invoices", sa.Column("paid_minor", sa.Integer(), server_default="0", nullable=False))
    op.add_column("invoices", sa.Column("coupon_code", sa.String(length=50), nullable=True))
    op.add_column("invoices", sa.Column("notes", sa.Text(), nullable=True))
    op.add_column("invoices", sa.Column("issued_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE invoices SET paid_minor = total_minor WHERE status = 'paid'")

    op.add_column("payments", sa.Column("idempotency_key", sa.String(length=255), nullable=True))
    op.create_index(op.f("ix_payments_idempotency_key"), "payments", ["idempotency_key"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_payments_idempotency_key"), table_name="payments")
    op.drop_column("payments", "idempotency_key")

    op.drop_column("invoices", "issued_at")
    op.drop_column("invoices", "notes")
    op.drop_column("invoices", "coupon_code")
    op.drop_column("invoices", "paid_minor")
    op.drop_column("invoices", "discount_minor")
    op.drop_column("invoices", "invoice_type")
    op.alter_column("invoices", "subscription_id", existing_type=sa.Uuid(), nullable=False)

    op.drop_index("ix_subscriptions_unique_active_per_customer_plan", table_name="subscriptions")
    op.drop_column("subscriptions", "expired_at")
    op.drop_column("subscriptions", "resumed_at")
    op.drop_column("subscriptions", "paused_at")

    op.drop_constraint("fk_plans_product_id", "plans", type_="foreignkey")
    op.drop_index(op.f("ix_plans_product_id"), table_name="plans")
    op.drop_column("plans", "is_archived")
    op.drop_column("plans", "features")
    op.drop_column("plans", "description")
    op.drop_column("plans", "product_id")

    op.drop_column("customers", "is_active")
    op.drop_column("customers", "gstin")
    op.drop_column("customers", "billing_address")
    op.drop_column("customers", "company_name")

    op.drop_table("notifications")
    op.drop_table("billing_events")
    op.drop_table("refunds")
    op.drop_table("ledger_entries")
    op.drop_table("coupons")
    op.drop_table("tax_configurations")
    op.drop_table("products")
