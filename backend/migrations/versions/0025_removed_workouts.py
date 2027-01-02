"""Keep a removed workout parent for feedback while clearing actual details."""

import sqlalchemy as sa
from alembic import op

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("workout_logs", sa.Column("removed_at", sa.DateTime(timezone=True)))


def downgrade():
    op.drop_column("workout_logs", "removed_at")
