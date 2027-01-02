"""Optional avatars are separate from progress photos and grants."""

import sqlalchemy as sa
from alembic import op

revision = "0026"
down_revision = "0025"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "avatars",
        sa.Column(
            "owner_id", sa.Uuid(), sa.ForeignKey("accounts.id"), primary_key=True
        ),
        sa.Column("id", sa.Uuid(), nullable=False, unique=True),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
    )


def downgrade():
    op.drop_table("avatars")
