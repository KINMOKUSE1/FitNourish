"""Persist minimal AI previews and reviewed proposals, separate from plan drafts."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0027"
down_revision = "0026"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "ai_reviews",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "draft_id", sa.Uuid(), sa.ForeignKey("plan_drafts.id"), nullable=False
        ),
        sa.Column("author_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("request", postgresql.JSONB(), nullable=False),
        sa.Column("payload", postgresql.JSONB(), nullable=False),
        sa.Column("draft_revision", sa.Integer(), nullable=False),
        sa.Column("mode", sa.String(16)),
        sa.Column("data_consent", sa.String(16)),
        sa.Column("proposal", postgresql.JSONB()),
        sa.Column("problem", postgresql.JSONB()),
        sa.Column("model", sa.String(200)),
        sa.Column("usage", postgresql.JSONB()),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_ai_reviews_draft_id", "ai_reviews", ["draft_id"])


def downgrade():
    op.drop_table("ai_reviews")
