"""Retain the reviewed stage recommendation on a new private draft."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("plan_drafts", sa.Column("origin", postgresql.JSONB()))


def downgrade():
    op.drop_column("plan_drafts", "origin")
