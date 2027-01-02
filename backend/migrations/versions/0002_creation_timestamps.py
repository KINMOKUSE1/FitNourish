"""Add server creation timestamps to accounts and sessions.

Existing rows receive this migration transaction's current timestamp because
original creation times were not recorded and cannot be reconstructed.
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade():
    for table in ("accounts", "sessions"):
        op.add_column(
            table,
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )


def downgrade():
    for table in ("sessions", "accounts"):
        op.drop_column(table, "created_at")
