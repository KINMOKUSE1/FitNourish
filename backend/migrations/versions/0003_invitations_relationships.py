"""Single-use invitations, coaching relationships and transactional notifications."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "coach_profiles",
        sa.Column(
            "coach_id", sa.Uuid(), sa.ForeignKey("accounts.id"), primary_key=True
        ),
        sa.Column("display_name", sa.String(100), nullable=False),
        sa.Column("introduction", sa.Text(), nullable=False),
    )
    op.create_table(
        "invitations",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("coach_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column("code_digest", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.Column("consumed_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_invitations_coach_id", "invitations", ["coach_id"])
    op.create_table(
        "coaching_relationships",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "invitation_id",
            sa.Uuid(),
            sa.ForeignKey("invitations.id"),
            nullable=False,
            unique=True,
        ),
        sa.Column("coach_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False),
        sa.Column(
            "student_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column(
            "started_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.Column("ended_by", sa.Uuid(), sa.ForeignKey("accounts.id")),
        sa.CheckConstraint("coach_id <> student_id", name="different_participants"),
        sa.CheckConstraint("(ended_at IS NULL) = (ended_by IS NULL)", name="end_actor"),
    )
    op.create_index(
        "one_current_coach",
        "coaching_relationships",
        ["student_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    for column in ("coach_id", "student_id"):
        op.create_index(
            f"ix_coaching_relationships_{column}", "coaching_relationships", [column]
        )
    op.create_table(
        "invitation_accept_receipts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "account_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column("key", sa.String(200), nullable=False),
        sa.Column("request_digest", sa.String(64), nullable=False),
        sa.Column(
            "relationship_id",
            sa.Uuid(),
            sa.ForeignKey("coaching_relationships.id"),
            nullable=False,
        ),
        sa.UniqueConstraint("account_id", "key", name="accept_key"),
    )
    op.create_table(
        "notifications",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "account_id", sa.Uuid(), sa.ForeignKey("accounts.id"), nullable=False
        ),
        sa.Column(
            "relationship_id",
            sa.Uuid(),
            sa.ForeignKey("coaching_relationships.id"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(32), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("read_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_notifications_account_id", "notifications", ["account_id"])


def downgrade():
    for table in (
        "notifications",
        "invitation_accept_receipts",
        "coaching_relationships",
        "invitations",
        "coach_profiles",
    ):
        op.drop_table(table)
