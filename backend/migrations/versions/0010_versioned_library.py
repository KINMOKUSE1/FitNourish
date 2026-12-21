"""Stable public library identities with immutable content revisions."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "library_items",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("kind", sa.String(16), nullable=False),
        sa.Column("name_key", sa.String(200), nullable=False),
        sa.Column("state_key", sa.String(20), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )
    op.create_index("ix_library_items_kind", "library_items", ["kind"])
    op.create_table(
        "library_versions",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "item_id", sa.Uuid(), sa.ForeignKey("library_items.id"), nullable=False
        ),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("data", JSONB(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("item_id", "number", name="library_version_number"),
    )
    op.create_index("ix_library_versions_item_id", "library_versions", ["item_id"])


def downgrade():
    op.drop_table("library_versions")
    op.drop_table("library_items")
