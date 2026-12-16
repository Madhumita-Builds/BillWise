"""add agreed_price_minor to subscriptions

Revision ID: b4c5d6e7f8a9
Revises: a3b4c5d6e7f8
Create Date: 2026-12-16 15:50:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "b4c5d6e7f8a9"
down_revision = "a3b4c5d6e7f8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "subscriptions",
        sa.Column("agreed_price_minor", sa.Integer(), nullable=True),
    )
    op.create_check_constraint(
        "ck_subscriptions_agreed_price_non_negative",
        "subscriptions",
        "agreed_price_minor IS NULL OR agreed_price_minor >= 0",
    )


def downgrade() -> None:
    op.drop_constraint(
        "ck_subscriptions_agreed_price_non_negative",
        "subscriptions",
        type_="check",
    )
    op.drop_column("subscriptions", "agreed_price_minor")
