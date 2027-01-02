"""Preserve existing version IDs and content in typed relational tables (A6)."""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None

FIELDS = {
    "exercise": [
        ("body_part", "bodyPart", sa.String(200)),
        ("equipment", "equipment", sa.String(200)),
        ("measure_kind", "measureKind", sa.String(32)),
        ("instructions", "instructions", sa.Text()),
    ],
    "food": [
        ("category", "category", sa.String(200)),
        ("state", "state", sa.String(20)),
        ("unit", "unit", sa.String(20)),
        ("energy_kcal", "energyKcal", sa.Numeric(12, 4)),
        ("protein_g", "proteinG", sa.Numeric(12, 4)),
        ("fat_g", "fatG", sa.Numeric(12, 4)),
        ("carbohydrate_g", "carbohydrateG", sa.Numeric(12, 4)),
        ("source", "source", sa.Text()),
    ],
}


def upgrade():
    for kind, fields in FIELDS.items():
        table = f"{kind}_versions"
        op.create_table(
            table,
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column(
                "item_id", sa.Uuid(), sa.ForeignKey("library_items.id"), nullable=False
            ),
            sa.Column("number", sa.Integer(), nullable=False),
            sa.Column("name", sa.String(200), nullable=False),
            sa.Column("is_demo", sa.Boolean(), nullable=False),
            sa.Column("enabled", sa.Boolean(), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            *(
                sa.Column(column, datatype, nullable=False)
                for column, _, datatype in fields
            ),
            sa.UniqueConstraint("item_id", "number", name=f"{kind}_version_number"),
        )
        op.create_index(f"ix_{table}_item_id", table, ["item_id"])
        columns = ", ".join(column for column, _, _ in fields)
        values = ", ".join(
            f"(v.data->>'{key}')::{datatype.compile(dialect=op.get_bind().dialect)}"
            for _, key, datatype in fields
        )
        op.execute(
            sa.text(
                f"INSERT INTO {table} "
                f"(id,item_id,number,name,is_demo,enabled,created_at,{columns}) "
                "SELECT v.id,v.item_id,v.number,v.data->>'name',"
                "(v.data->>'isDemo')::boolean,(v.data->>'enabled')::boolean,"
                f"v.created_at,{values} FROM library_versions v "
                "JOIN library_items i ON v.item_id=i.id "
                f"WHERE i.kind='{kind}'"
            )
        )
    op.drop_table("library_versions")


def downgrade():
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
    for kind, fields in FIELDS.items():
        pairs = ", ".join(f"'{key}',{column}" for column, key, _ in fields)
        op.execute(
            sa.text(
                "INSERT INTO library_versions(id,item_id,number,data,created_at) "
                "SELECT id,item_id,number,jsonb_build_object('name',name,"
                f"'isDemo',is_demo,'enabled',enabled,{pairs}),created_at "
                f"FROM {kind}_versions"
            )
        )
        op.drop_table(f"{kind}_versions")
