"""Single photo grants; ending a relationship makes all its grants ineffective."""

import sqlalchemy as sa
from alembic import op

revision = "0019"
down_revision = "0018"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "photo_grants",
        sa.Column("photo_id", sa.Uuid(), sa.ForeignKey("photos.id"), primary_key=True),
        sa.Column(
            "relationship_id",
            sa.Uuid(),
            sa.ForeignKey("coaching_relationships.id"),
            primary_key=True,
        ),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
    )
    op.execute("""INSERT INTO photo_grants (photo_id,relationship_id)
        SELECT p.id,p.relationship_id FROM photos p
        JOIN coaching_relationships r ON r.id=p.relationship_id
        WHERE p.taken_on >= (r.started_at AT TIME ZONE 'Asia/Shanghai')::date
    """)


def downgrade():
    op.drop_table("photo_grants")
