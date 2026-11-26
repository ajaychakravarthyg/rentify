"""money in paise, availability, session version

Revision ID: d8a33b625d9d
Revises: 16399cae869d
Create Date: 2026-11-26 09:12:50.953208
"""
from typing import Sequence, Union

from alembic import op
import geoalchemy2
import sqlalchemy as sa


revision: str = 'd8a33b625d9d'
down_revision: Union[str, None] = '16399cae869d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- money: Numeric rupees -> BigInteger paise, converting existing values (no data loss) ---
    op.add_column("items", sa.Column("price_per_day_paise", sa.BigInteger(), nullable=True))
    op.add_column("items", sa.Column("deposit_paise", sa.BigInteger(), server_default=sa.text("0"), nullable=True))
    op.execute("UPDATE items SET price_per_day_paise = ROUND(price_per_day * 100), "
               "deposit_paise = ROUND(COALESCE(deposit, 0) * 100)")
    op.alter_column("items", "price_per_day_paise", nullable=False)
    op.alter_column("items", "deposit_paise", nullable=False)
    op.drop_column("items", "price_per_day")
    op.drop_column("items", "deposit")

    op.add_column("rental_requests", sa.Column("max_price_per_day_paise", sa.BigInteger(), nullable=True))
    op.execute("UPDATE rental_requests SET max_price_per_day_paise = ROUND(max_price_per_day * 100) "
               "WHERE max_price_per_day IS NOT NULL")
    op.drop_column("rental_requests", "max_price_per_day")

    # --- availability ---
    op.create_table(
        "item_blocks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("item_id", sa.Integer(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("reason", sa.String(length=20), server_default=sa.text("'owner'"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("end_date >= start_date", name="ck_item_blocks_order"),
        sa.ForeignKeyConstraint(["item_id"], ["items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_item_blocks_item_id"), "item_blocks", ["item_id"], unique=False)

    # --- session revocation ---
    op.add_column("users", sa.Column("token_version", sa.Integer(), server_default=sa.text("0"), nullable=False))


def downgrade() -> None:
    op.drop_column("users", "token_version")
    op.drop_index(op.f("ix_item_blocks_item_id"), table_name="item_blocks")
    op.drop_table("item_blocks")

    op.add_column("rental_requests", sa.Column("max_price_per_day", sa.Numeric(10, 2), nullable=True))
    op.execute("UPDATE rental_requests SET max_price_per_day = max_price_per_day_paise / 100.0")
    op.drop_column("rental_requests", "max_price_per_day_paise")

    op.add_column("items", sa.Column("price_per_day", sa.Numeric(10, 2), nullable=True))
    op.add_column("items", sa.Column("deposit", sa.Numeric(10, 2), nullable=True))
    op.execute("UPDATE items SET price_per_day = price_per_day_paise / 100.0, deposit = deposit_paise / 100.0")
    op.alter_column("items", "price_per_day", nullable=False)
    op.drop_column("items", "price_per_day_paise")
    op.drop_column("items", "deposit_paise")
