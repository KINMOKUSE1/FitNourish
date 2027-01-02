"""Immutable delivery snapshots, relational prescribed sets and exclusive windows."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import DATERANGE, JSONB, ExcludeConstraint

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.create_unique_constraint(
        "relationship_student", "coaching_relationships", ["id", "student_id"]
    )
    op.create_table(
        "plan_versions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "draft_id",
            sa.Uuid(),
            sa.ForeignKey("plan_drafts.id"),
            unique=True,
            nullable=False,
        ),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("relationship_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("original_start", sa.Date(), nullable=False),
        sa.Column("original_end", sa.Date(), nullable=False),
        sa.Column("profile_snapshot", JSONB(), nullable=False),
        sa.Column("content_snapshot", JSONB(), nullable=False),
        sa.Column("risk_acknowledgement", sa.Text()),
        sa.Column(
            "published_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("id", "student_id", name="plan_version_student"),
        sa.UniqueConstraint("id", "student_id", "kind", name="plan_version_context"),
        sa.ForeignKeyConstraint(
            ["relationship_id", "student_id"],
            ["coaching_relationships.id", "coaching_relationships.student_id"],
            name="plan_version_relationship_student",
        ),
        sa.CheckConstraint("original_end >= original_start", name="plan_version_dates"),
    )
    for column in ("student_id", "relationship_id"):
        op.create_index(f"ix_plan_versions_{column}", "plan_versions", [column])
    op.create_table(
        "plan_windows",
        sa.Column("version_id", sa.Uuid(), primary_key=True),
        sa.Column("student_id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("effective_days", DATERANGE(), nullable=False),
        sa.ForeignKeyConstraint(
            ["version_id", "student_id", "kind"],
            ["plan_versions.id", "plan_versions.student_id", "plan_versions.kind"],
            name="plan_window_context",
        ),
        ExcludeConstraint(
            ("student_id", "="),
            ("kind", "="),
            ("effective_days", "&&"),
            name="non_overlapping_plans",
            using="gist",
        ),
        sa.CheckConstraint("NOT isempty(effective_days)", name="plan_window_not_empty"),
    )
    op.create_index("ix_plan_windows_student_id", "plan_windows", ["student_id"])
    op.create_table(
        "workout_slots",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("version_id", sa.Uuid(), nullable=False),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.ForeignKeyConstraint(
            ["version_id", "student_id"],
            ["plan_versions.id", "plan_versions.student_id"],
            name="workout_version_student",
        ),
        sa.UniqueConstraint("version_id", "day", "ordinal", name="workout_day_order"),
    )
    for column in ("version_id", "student_id"):
        op.create_index(f"ix_workout_slots_{column}", "workout_slots", [column])
    op.create_table(
        "prescribed_sets",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "slot_id", sa.Uuid(), sa.ForeignKey("workout_slots.id"), nullable=False
        ),
        sa.Column(
            "exercise_version_id",
            sa.Uuid(),
            sa.ForeignKey("exercise_versions.id"),
            nullable=False,
        ),
        sa.Column("exercise_order", sa.Integer(), nullable=False),
        sa.Column("set_no", sa.Integer(), nullable=False),
        sa.Column("target_kg", sa.Numeric(7, 2)),
        sa.Column("target_reps", sa.Integer()),
        sa.Column("target_seconds", sa.Integer()),
        sa.Column("rest_seconds", sa.Integer(), nullable=False),
        sa.UniqueConstraint(
            "slot_id", "exercise_order", "set_no", name="prescribed_set_order"
        ),
    )
    op.create_index("ix_prescribed_sets_slot_id", "prescribed_sets", ["slot_id"])
    op.create_table(
        "plan_events",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "version_id", sa.Uuid(), sa.ForeignKey("plan_versions.id"), nullable=False
        ),
        sa.Column("actor_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("action", sa.String(32), nullable=False),
        sa.Column("previous_days", DATERANGE()),
        sa.Column("new_days", DATERANGE()),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_plan_events_version_id", "plan_events", ["version_id"])


def downgrade():
    for table in (
        "plan_events",
        "prescribed_sets",
        "workout_slots",
        "plan_windows",
        "plan_versions",
    ):
        op.drop_table(table)
    op.drop_constraint("relationship_student", "coaching_relationships", type_="unique")
