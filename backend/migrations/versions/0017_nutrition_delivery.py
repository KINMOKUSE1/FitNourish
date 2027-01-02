"""Immutable relational daily nutrition targets, meals and food quantities."""

import sqlalchemy as sa
from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "nutrition_days",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("version_id", sa.Uuid(), nullable=False),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("day", sa.Date(), nullable=False),
        *(
            sa.Column(name, sa.Numeric(12, 4), nullable=False)
            for name in ("energy_kcal", "protein_g", "fat_g", "carbohydrate_g")
        ),
        sa.ForeignKeyConstraint(
            ["version_id", "student_id"],
            ["plan_versions.id", "plan_versions.student_id"],
            name="nutrition_version_student",
        ),
        sa.UniqueConstraint("version_id", "day", name="nutrition_version_day"),
    )
    for column in ("version_id", "student_id"):
        op.create_index(f"ix_nutrition_days_{column}", "nutrition_days", [column])
    op.create_table(
        "meal_slots",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "nutrition_day_id",
            sa.Uuid(),
            sa.ForeignKey("nutrition_days.id"),
            nullable=False,
        ),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.UniqueConstraint("nutrition_day_id", "ordinal", name="meal_day_order"),
    )
    op.create_index(
        "ix_meal_slots_nutrition_day_id", "meal_slots", ["nutrition_day_id"]
    )
    op.create_table(
        "meal_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "meal_slot_id", sa.Uuid(), sa.ForeignKey("meal_slots.id"), nullable=False
        ),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column(
            "food_version_id",
            sa.Uuid(),
            sa.ForeignKey("food_versions.id"),
            nullable=False,
        ),
        sa.Column("grams", sa.Numeric(9, 2), nullable=False),
        sa.UniqueConstraint("meal_slot_id", "ordinal", name="meal_item_order"),
    )
    op.create_index("ix_meal_items_meal_slot_id", "meal_items", ["meal_slot_id"])


def downgrade():
    for table in ("meal_items", "meal_slots", "nutrition_days"):
        op.drop_table(table)
