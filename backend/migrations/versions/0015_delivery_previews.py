"""Short-lived basis for explicit plan delivery confirmation."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "delivery_previews",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "draft_id", sa.Uuid(), sa.ForeignKey("plan_drafts.id"), nullable=False
        ),
        sa.Column("basis", JSONB(), nullable=False),
        sa.Column("effective_from", sa.Date(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_delivery_previews_draft_id", "delivery_previews", ["draft_id"])


def downgrade():
    op.drop_table("delivery_previews")
