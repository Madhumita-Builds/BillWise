"""add invoice tax_rate_percent and notification delivery fields

Revision ID: e1a2b3c4d5f6
Revises: d8f1a2b3c4e5
Create Date: 2026-12-12 16:00:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e1a2b3c4d5f6"
down_revision: Union[str, None] = "d8f1a2b3c4e5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("invoices", sa.Column("tax_rate_percent", sa.Numeric(precision=5, scale=2), nullable=True))
    op.add_column("notifications", sa.Column("error_message", sa.Text(), nullable=True))
    op.add_column("notifications", sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("notifications", "sent_at")
    op.drop_column("notifications", "error_message")
    op.drop_column("invoices", "tax_rate_percent")
