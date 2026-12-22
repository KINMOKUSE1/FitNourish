"""Separate record feedback from private conversations with original-relation FKs."""

import sqlalchemy as sa
from alembic import op

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade():
    op.create_unique_constraint(
        "workout_original_relation", "workout_logs", ["id", "relationship_id"]
    )
    op.create_unique_constraint(
        "meal_original_relation", "meal_logs", ["id", "relationship_id"]
    )
    op.create_table(
        "feedback_threads",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "relationship_id",
            sa.Uuid(),
            sa.ForeignKey("coaching_relationships.id"),
            nullable=False,
        ),
        sa.Column("workout_log_id", sa.Uuid(), unique=True),
        sa.Column("meal_log_id", sa.Uuid(), unique=True),
        sa.CheckConstraint(
            "(workout_log_id IS NULL) <> (meal_log_id IS NULL)",
            name="feedback_one_source",
        ),
        sa.ForeignKeyConstraint(
            ["workout_log_id", "relationship_id"],
            ["workout_logs.id", "workout_logs.relationship_id"],
            name="feedback_workout_relation",
        ),
        sa.ForeignKeyConstraint(
            ["meal_log_id", "relationship_id"],
            ["meal_logs.id", "meal_logs.relationship_id"],
            name="feedback_meal_relation",
        ),
    )
    op.add_column("conversations", sa.Column("feedback_thread_id", sa.Uuid()))
    op.create_foreign_key(
        "conversations_feedback_thread_id_fkey",
        "conversations",
        "feedback_threads",
        ["feedback_thread_id"],
        ["id"],
    )
    op.create_unique_constraint(
        "conversations_feedback_thread_id_key", "conversations", ["feedback_thread_id"]
    )
    op.drop_constraint(
        "conversations_relationship_id_key", "conversations", type_="unique"
    )
    op.create_index(
        "one_private_conversation",
        "conversations",
        ["relationship_id"],
        unique=True,
        postgresql_where=sa.text("feedback_thread_id IS NULL"),
    )
    op.create_index(
        "ix_conversations_relationship_id", "conversations", ["relationship_id"]
    )


def downgrade():
    op.drop_index("ix_conversations_relationship_id", "conversations")
    op.drop_index("one_private_conversation", "conversations")
    op.drop_constraint(
        "conversations_feedback_thread_id_key", "conversations", type_="unique"
    )
    op.drop_constraint(
        "conversations_feedback_thread_id_fkey", "conversations", type_="foreignkey"
    )
    op.drop_column("conversations", "feedback_thread_id")
    op.drop_table("feedback_threads")
    op.create_unique_constraint(
        "conversations_relationship_id_key", "conversations", ["relationship_id"]
    )
    op.drop_constraint("meal_original_relation", "meal_logs", type_="unique")
    op.drop_constraint("workout_original_relation", "workout_logs", type_="unique")
