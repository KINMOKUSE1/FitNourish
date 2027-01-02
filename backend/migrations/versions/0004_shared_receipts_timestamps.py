"""Align shared receipts, notifications and creation timestamps with domain docs."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade():
    for table in ("coach_profiles", "invitations", "invitation_accept_receipts"):
        op.add_column(
            table,
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            ),
        )
    op.rename_table("invitation_accept_receipts", "request_receipts")
    op.drop_constraint("accept_key", "request_receipts", type_="unique")
    op.add_column(
        "request_receipts",
        sa.Column(
            "operation", sa.String(100), nullable=False, server_default="acceptInvite"
        ),
    )
    op.alter_column("request_receipts", "operation", server_default=None)
    op.drop_constraint(
        "invitation_accept_receipts_relationship_id_fkey",
        "request_receipts",
        type_="foreignkey",
    )
    op.alter_column(
        "request_receipts", "relationship_id", new_column_name="resource_id"
    )
    op.create_unique_constraint(
        "request_key", "request_receipts", ["account_id", "operation", "key"]
    )
    op.alter_column("notifications", "account_id", new_column_name="recipient_id")
    op.alter_column("notifications", "kind", new_column_name="event_type")
    op.drop_index("ix_notifications_account_id", "notifications")
    op.create_index("ix_notifications_recipient_id", "notifications", ["recipient_id"])


def downgrade():
    op.drop_index("ix_notifications_recipient_id", "notifications")
    op.alter_column("notifications", "recipient_id", new_column_name="account_id")
    op.alter_column("notifications", "event_type", new_column_name="kind")
    op.create_index("ix_notifications_account_id", "notifications", ["account_id"])
    op.drop_constraint("request_key", "request_receipts", type_="unique")
    op.alter_column(
        "request_receipts", "resource_id", new_column_name="relationship_id"
    )
    op.create_foreign_key(
        "invitation_accept_receipts_relationship_id_fkey",
        "request_receipts",
        "coaching_relationships",
        ["relationship_id"],
        ["id"],
    )
    op.drop_column("request_receipts", "operation")
    op.create_unique_constraint("accept_key", "request_receipts", ["account_id", "key"])
    op.rename_table("request_receipts", "invitation_accept_receipts")
    for table in ("coach_profiles", "invitations", "invitation_accept_receipts"):
        op.drop_column(table, "created_at")
