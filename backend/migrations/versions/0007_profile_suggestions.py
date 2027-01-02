"""Deliver profile suggestions independently from the student's self-report."""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "profile_suggestions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "relationship_id",
            sa.Uuid(),
            sa.ForeignKey("coaching_relationships.id"),
            nullable=False,
        ),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("step", sa.String(16)),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        "ix_profile_suggestions_relationship_id",
        "profile_suggestions",
        ["relationship_id"],
    )


def downgrade():
    op.drop_index("ix_profile_suggestions_relationship_id", "profile_suggestions")
    op.drop_table("profile_suggestions")
