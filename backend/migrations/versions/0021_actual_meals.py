"""Actual meal ledger and quantities, independent from planned food."""

import sqlalchemy as sa
from alembic import op

revision = "0021"
down_revision = "0020"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "meal_logs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column(
            "relationship_id", sa.Uuid(), sa.ForeignKey("coaching_relationships.id")
        ),
        sa.Column(
            "meal_slot_id", sa.Uuid(), sa.ForeignKey("meal_slots.id"), unique=True
        ),
        sa.Column("eaten_on", sa.Date(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    for name in ("student_id", "eaten_on"):
        op.create_index(f"ix_meal_logs_{name}", "meal_logs", [name])
    op.create_table(
        "intake_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "meal_log_id", sa.Uuid(), sa.ForeignKey("meal_logs.id"), nullable=False
        ),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column(
            "food_version_id",
            sa.Uuid(),
            sa.ForeignKey("food_versions.id"),
            nullable=False,
        ),
        sa.Column("grams", sa.Numeric(9, 2), nullable=False),
        sa.UniqueConstraint("meal_log_id", "ordinal", name="intake_item_order"),
    )
    op.create_index("ix_intake_items_meal_log_id", "intake_items", ["meal_log_id"])


def downgrade():
    op.drop_table("intake_items")
    op.drop_table("meal_logs")
