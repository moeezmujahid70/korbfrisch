"""initial tables

Revision ID: c104cefc5753
Revises:
Create Date: 2026-12-24 23:32:10.403555

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c104cefc5753"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.execute(sa.schema.CreateSequence(sa.Sequence("order_number_seq", start=1001)))
    op.create_table(
        "delivery_days",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("date", sa.Date(), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("area", sa.String(), nullable=False),
        sa.Column("is_open", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_delivery_days")),
        sa.UniqueConstraint("date", name=op.f("uq_delivery_days_date")),
    )
    op.create_table(
        "products",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("slug", sa.String(), nullable=False),
        sa.Column(
            "category",
            sa.Enum(
                "meat",
                "groceries",
                "masalas",
                "meal_boxes",
                name="category",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("name_de", sa.String(), nullable=False),
        sa.Column("name_en", sa.String(), nullable=False),
        sa.Column("description_de", sa.String(), nullable=False),
        sa.Column("description_en", sa.String(), nullable=False),
        sa.Column("origin_de", sa.String(), nullable=True),
        sa.Column("origin_en", sa.String(), nullable=True),
        sa.Column("ingredients_de", sa.String(), nullable=True),
        sa.Column("ingredients_en", sa.String(), nullable=True),
        sa.Column("allergens_de", sa.String(), nullable=True),
        sa.Column("allergens_en", sa.String(), nullable=True),
        sa.Column("storage_de", sa.String(), nullable=True),
        sa.Column("storage_en", sa.String(), nullable=True),
        sa.Column("image_key", sa.String(), nullable=True),
        sa.Column("available", sa.Boolean(), nullable=False),
        sa.Column("hidden", sa.Boolean(), nullable=False),
        sa.Column("sort", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_products")),
        sa.UniqueConstraint("slug", name=op.f("uq_products_slug")),
    )
    op.create_table(
        "settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("min_order_cents", sa.Integer(), nullable=False),
        sa.Column("delivery_fee_cents", sa.Integer(), nullable=False),
        sa.CheckConstraint("id = 1", name=op.f("ck_settings_single_row")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_settings")),
    )
    op.create_table(
        "orders",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column(
            "number",
            sa.Integer(),
            server_default=sa.text("nextval('order_number_seq')"),
            nullable=False,
        ),
        sa.Column("public_code", sa.String(), nullable=False),
        sa.Column("client_token", sa.Uuid(), nullable=False),
        sa.Column(
            "source",
            sa.Enum(
                "website",
                "website_whatsapp",
                "whatsapp_chat",
                name="source",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.Enum(
                "new",
                "confirmed",
                "packed",
                "delivered",
                "cancelled",
                name="status",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("paid", sa.Boolean(), nullable=False),
        sa.Column(
            "locale",
            sa.Enum(
                "de", "en", name="locale", native_enum=False, create_constraint=True, length=30
            ),
            nullable=False,
        ),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("phone", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("address", sa.String(), nullable=False),
        sa.Column("room", sa.String(), nullable=True),
        sa.Column("note", sa.String(), nullable=True),
        sa.Column("delivery_day_id", sa.Integer(), nullable=False),
        sa.Column(
            "payment_method",
            sa.Enum(
                "cash",
                "bank_transfer",
                name="payment_method",
                native_enum=False,
                create_constraint=True,
                length=30,
            ),
            nullable=False,
        ),
        sa.Column("delivery_fee_cents", sa.Integer(), nullable=False),
        sa.Column("estimated_total_cents", sa.Integer(), nullable=False),
        sa.Column("final_total_cents", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["delivery_day_id"], ["delivery_days.id"], name=op.f("fk_orders_delivery_day_id")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_orders")),
        sa.UniqueConstraint("client_token", name=op.f("uq_orders_client_token")),
        sa.UniqueConstraint("number", name=op.f("uq_orders_number")),
        sa.UniqueConstraint("public_code", name=op.f("uq_orders_public_code")),
    )
    op.create_index(op.f("ix_orders_delivery_day_id"), "orders", ["delivery_day_id"], unique=False)
    op.create_index(op.f("ix_orders_phone"), "orders", ["phone"], unique=False)
    op.create_table(
        "product_options",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("name_de", sa.String(), nullable=True),
        sa.Column("name_en", sa.String(), nullable=True),
        sa.Column("explanation_de", sa.String(), nullable=True),
        sa.Column("explanation_en", sa.String(), nullable=True),
        sa.Column("pieces", sa.String(), nullable=True),
        sa.Column("serves", sa.String(), nullable=True),
        sa.Column("pack_amount", sa.Integer(), nullable=False),
        sa.Column(
            "pack_unit",
            sa.Enum(
                "g", "ml", name="pack_unit", native_enum=False, create_constraint=True, length=30
            ),
            nullable=False,
        ),
        sa.Column("pack_approx", sa.Boolean(), nullable=False),
        sa.Column("price_cents", sa.Integer(), nullable=False),
        sa.Column("available", sa.Boolean(), nullable=False),
        sa.Column("is_default", sa.Boolean(), nullable=False),
        sa.Column("sort", sa.Integer(), nullable=False),
        sa.CheckConstraint("pack_amount > 0", name=op.f("ck_product_options_pack_positive")),
        sa.CheckConstraint("price_cents > 0", name=op.f("ck_product_options_price_positive")),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name=op.f("fk_product_options_product_id")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_product_options")),
    )
    op.create_index(
        op.f("ix_product_options_product_id"), "product_options", ["product_id"], unique=False
    )
    op.create_index(
        "uq_product_options_one_default",
        "product_options",
        ["product_id"],
        unique=True,
        postgresql_where=sa.text("is_default"),
    )
    op.create_table(
        "order_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("order_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column("option_id", sa.Integer(), nullable=False),
        sa.Column("name_de", sa.String(), nullable=False),
        sa.Column("name_en", sa.String(), nullable=False),
        sa.Column("option_name_de", sa.String(), nullable=True),
        sa.Column("option_name_en", sa.String(), nullable=True),
        sa.Column("pack_amount", sa.Integer(), nullable=False),
        sa.Column(
            "pack_unit",
            sa.Enum(
                "g", "ml", name="pack_unit", native_enum=False, create_constraint=True, length=30
            ),
            nullable=False,
        ),
        sa.Column("unit_price_cents", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("final_weight_g", sa.Integer(), nullable=True),
        sa.Column("final_price_cents", sa.Integer(), nullable=True),
        sa.CheckConstraint("quantity > 0", name=op.f("ck_order_items_quantity_positive")),
        sa.ForeignKeyConstraint(
            ["option_id"], ["product_options.id"], name=op.f("fk_order_items_option_id")
        ),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], name=op.f("fk_order_items_order_id")),
        sa.ForeignKeyConstraint(
            ["product_id"], ["products.id"], name=op.f("fk_order_items_product_id")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_order_items")),
    )
    op.create_index(op.f("ix_order_items_order_id"), "order_items", ["order_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_order_items_order_id"), table_name="order_items")
    op.drop_table("order_items")
    op.drop_index(
        "uq_product_options_one_default",
        table_name="product_options",
        postgresql_where=sa.text("is_default"),
    )
    op.drop_index(op.f("ix_product_options_product_id"), table_name="product_options")
    op.drop_table("product_options")
    op.drop_index(op.f("ix_orders_phone"), table_name="orders")
    op.drop_index(op.f("ix_orders_delivery_day_id"), table_name="orders")
    op.drop_table("orders")
    op.drop_table("settings")
    op.drop_table("products")
    op.drop_table("delivery_days")
    op.execute(sa.schema.DropSequence(sa.Sequence("order_number_seq")))
