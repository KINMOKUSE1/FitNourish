"""Actual workout sessions and individual saved sets."""

import sqlalchemy as sa
from alembic import op

revision = "0020"
down_revision = "0019"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "workout_logs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column(
            "relationship_id", sa.Uuid(), sa.ForeignKey("coaching_relationships.id")
        ),
        sa.Column("slot_id", sa.Uuid(), sa.ForeignKey("workout_slots.id"), unique=True),
        sa.Column("performed_on", sa.Date(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    for name in ("student_id", "performed_on"):
        op.create_index(f"ix_workout_logs_{name}", "workout_logs", [name])
    op.create_table(
        "workout_exercises",
        sa.Column(
            "workout_log_id",
            sa.Uuid(),
            sa.ForeignKey("workout_logs.id"),
            primary_key=True,
        ),
        sa.Column("ordinal", sa.Integer(), primary_key=True),
        sa.Column(
            "exercise_version_id",
            sa.Uuid(),
            sa.ForeignKey("exercise_versions.id"),
            nullable=False,
        ),
        sa.Column("expected_sets", sa.Integer(), nullable=False),
    )
    op.create_table(
        "set_logs",
        sa.Column("workout_log_id", sa.Uuid(), primary_key=True),
        sa.Column("exercise_order", sa.Integer(), primary_key=True),
        sa.Column("set_no", sa.Integer(), primary_key=True),
        sa.Column("kg", sa.Numeric(7, 2)),
        sa.Column("reps", sa.Integer()),
        sa.Column("seconds", sa.Integer()),
        sa.ForeignKeyConstraint(
            ["workout_log_id", "exercise_order"],
            ["workout_exercises.workout_log_id", "workout_exercises.ordinal"],
            name="set_log_exercise",
        ),
    )


def downgrade():
    op.drop_table("set_logs")
    op.drop_table("workout_exercises")
    op.drop_table("workout_logs")
