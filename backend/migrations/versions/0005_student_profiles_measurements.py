"""Student onboarding and its initial body measurements."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "student_profiles",
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), primary_key=True
        ),
        sa.Column("display_name", sa.String(100)),
        sa.Column("birth_date", sa.Date()),
        sa.Column("sex", sa.String(20)),
        sa.Column("height_cm", sa.Numeric(6, 2)),
        sa.Column("primary_goal", sa.String(200)),
        sa.Column("target_weight_kg", sa.Numeric(7, 2)),
        sa.Column("goal_deadline", sa.Date()),
        sa.Column("other_goals", sa.Text()),
        sa.Column("training", postgresql.JSONB(), nullable=False),
        sa.Column("diet", postgresql.JSONB(), nullable=False),
        sa.Column("limitations", postgresql.JSONB(), nullable=False),
        sa.Column("resume_step", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("revision > 0", name="profile_revision"),
    )
    op.create_table(
        "measurements",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("metric", sa.String(32), nullable=False),
        sa.Column("value", sa.Numeric(8, 2), nullable=False),
        sa.Column("measured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint("value >= 0", name="measurement_nonnegative"),
        sa.CheckConstraint(
            "metric IN ('weight_kg', 'body_fat_percent', "
            "'waist_cm', 'hip_cm', 'chest_cm')",
            name="measurement_metric",
        ),
    )
    op.create_index("ix_measurements_student_id", "measurements", ["student_id"])


def downgrade():
    op.drop_index("ix_measurements_student_id", "measurements")
    op.drop_table("measurements")
    op.drop_table("student_profiles")
