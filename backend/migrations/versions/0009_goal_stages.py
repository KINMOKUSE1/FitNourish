"""Freeze each stage's baseline and preserve ended goals."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "goals",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("primary_goal", sa.String(200), nullable=False),
        sa.Column("baseline_kg", sa.Numeric(7, 2)),
        sa.Column("target_kg", sa.Numeric(7, 2)),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.Column("deadline", sa.Date()),
        sa.Column("other_goals", sa.Text()),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index("ix_goals_student_id", "goals", ["student_id"])
    op.create_index(
        "one_current_goal",
        "goals",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )


def downgrade():
    op.drop_index("one_current_goal", "goals")
    op.drop_index("ix_goals_student_id", "goals")
    op.drop_table("goals")
