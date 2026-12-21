"""Prevent duplicate normalized food names in the same food state."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade():
    op.create_index(
        "food_identity",
        "library_items",
        ["name_key", "state_key"],
        unique=True,
        postgresql_where=sa.text("kind = 'food'"),
    )


def downgrade():
    op.drop_index("food_identity", "library_items")
