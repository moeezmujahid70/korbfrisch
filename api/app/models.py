import datetime as dt
import uuid

from sqlalchemy import (
    ARRAY,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    Sequence,
    String,
    UniqueConstraint,
    false,
    func,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

# For every text from outside: Postgres cannot store the zero character.
STORABLE = r"^[^\x00]*$"


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
            "pk": "pk_%(table_name)s",
        }
    )


def choice(name: str, *values: str) -> Enum:
    return Enum(*values, name=name, native_enum=False, create_constraint=True, length=30)


Timestamp = DateTime(timezone=True)


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(unique=True)
    category: Mapped[str] = mapped_column(
        choice("category", "meat", "groceries", "masalas", "meal_boxes")
    )
    name_de: Mapped[str]
    name_en: Mapped[str]
    description_de: Mapped[str]
    description_en: Mapped[str]
    origin_de: Mapped[str | None]
    origin_en: Mapped[str | None]
    ingredients_de: Mapped[str | None]
    ingredients_en: Mapped[str | None]
    allergens_de: Mapped[str | None]
    allergens_en: Mapped[str | None]
    storage_de: Mapped[str | None]
    storage_en: Mapped[str | None]
    producer_de: Mapped[str | None]
    producer_en: Mapped[str | None]
    nutrition_de: Mapped[str | None]
    nutrition_en: Mapped[str | None]
    image_key: Mapped[str | None]
    available: Mapped[bool] = mapped_column(default=True)
    hidden: Mapped[bool] = mapped_column(default=False)
    sort: Mapped[int] = mapped_column(default=0)
    # Goes up with every edit, so an outdated form cannot overwrite a newer one.
    version: Mapped[int] = mapped_column(default=1, server_default="1")

    # Ids of products that go well with this one, best first. Products are hidden, never deleted.
    goes_with: Mapped[list[int]] = mapped_column(ARRAY(Integer), default=list, server_default="{}")

    options: Mapped[list[ProductOption]] = relationship(
        back_populates="product", order_by="ProductOption.sort, ProductOption.id"
    )

    @property
    def visible_options(self) -> list[ProductOption]:
        return [option for option in self.options if not option.hidden]


class ProductOption(Base):
    """A cut or pack of a product. Every product has at least one."""

    __tablename__ = "product_options"
    __table_args__ = (
        CheckConstraint("price_cents > 0", name="price_positive"),
        CheckConstraint("pack_amount > 0", name="pack_positive"),
        Index(
            "uq_product_options_one_default",
            "product_id",
            unique=True,
            postgresql_where=text("is_default"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    name_de: Mapped[str | None]
    name_en: Mapped[str | None]
    explanation_de: Mapped[str | None]
    explanation_en: Mapped[str | None]
    pieces: Mapped[str | None]
    serves: Mapped[str | None]
    pack_amount: Mapped[int]
    pack_unit: Mapped[str] = mapped_column(choice("pack_unit", "g", "ml"), default="g")
    pack_approx: Mapped[bool] = mapped_column(default=False)
    price_cents: Mapped[int]
    available: Mapped[bool] = mapped_column(default=True)
    hidden: Mapped[bool] = mapped_column(default=False, server_default=false())
    is_default: Mapped[bool] = mapped_column(default=False)
    sort: Mapped[int] = mapped_column(default=0)

    product: Mapped[Product] = relationship(back_populates="options")


class DeliveryDay(Base):
    __tablename__ = "delivery_days"

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[dt.date] = mapped_column(unique=True)
    deadline_at: Mapped[dt.datetime] = mapped_column(Timestamp)
    area: Mapped[str] = mapped_column(default="Nürnberg")
    is_open: Mapped[bool] = mapped_column(default=True)


class Settings(Base):
    __tablename__ = "settings"
    __table_args__ = (CheckConstraint("id = 1", name="single_row"),)

    id: Mapped[int] = mapped_column(primary_key=True, default=1)
    min_order_cents: Mapped[int] = mapped_column(default=3000)
    delivery_fee_cents: Mapped[int] = mapped_column(default=200)
    # Both are off while they are empty.
    free_delivery_from_cents: Mapped[int | None]
    max_orders_per_day: Mapped[int | None]
    # A short text at the top of the shop, in both languages or not at all.
    notice_de: Mapped[str | None]
    notice_en: Mapped[str | None]
    notice_until: Mapped[dt.date | None]
    # Empty until known. The shop hides what is missing.
    contact_phone: Mapped[str | None]
    contact_email: Mapped[str | None]
    contact_telegram: Mapped[str | None]  # the name in https://t.me/name
    halal_de: Mapped[str | None]
    halal_en: Mapped[str | None]
    halal_valid_until: Mapped[dt.date | None]
    halal_certificate_key: Mapped[str | None]
    # The shop is a demo until the founder opens it.
    opened_at: Mapped[dt.datetime | None] = mapped_column(Timestamp)
    # Points outside the software that the founder has ticked off.
    launch_checks: Mapped[list[str]] = mapped_column(
        ARRAY(String), default=list, server_default="{}"
    )

    def delivery_fee_for(self, goods_cents: int) -> int:
        free_from = self.free_delivery_from_cents
        if free_from is not None and goods_cents >= free_from:
            return 0
        return self.delivery_fee_cents

    def halal_expired(self, today: dt.date) -> bool:
        """There is a halal text, but the shop may no longer show it."""
        ended = self.halal_valid_until is not None and self.halal_valid_until < today
        return self.halal_de is not None and ended


class LegalPage(Base):
    __tablename__ = "legal_pages"

    kind: Mapped[str] = mapped_column(
        choice("legal_kind", "imprint", "privacy", "terms", "returns"), primary_key=True
    )
    text_de: Mapped[str]
    text_en: Mapped[str]
    published: Mapped[bool]
    updated_at: Mapped[dt.datetime] = mapped_column(
        Timestamp, server_default=func.now(), onupdate=func.now()
    )


class Customer(Base):
    """An optional account. Whoever can read the email address can log in to it."""

    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True)  # lower case
    name: Mapped[str | None]
    phone: Mapped[str | None]
    address: Mapped[str | None]
    room: Mapped[str | None]
    payment_method: Mapped[str | None]
    # Further ones, each with label, address and room.
    addresses: Mapped[list[dict[str, str | None]]] = mapped_column(
        JSONB, default=list, server_default="[]"
    )
    created_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())


class CustomerSession(Base):
    __tablename__ = "customer_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(unique=True)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[dt.datetime] = mapped_column(Timestamp)

    customer: Mapped[Customer] = relationship()


class LoginCode(Base):
    """The one code that is currently valid for an email address."""

    __tablename__ = "login_codes"

    email: Mapped[str] = mapped_column(primary_key=True)
    code_hash: Mapped[str]
    sent_at: Mapped[dt.datetime] = mapped_column(Timestamp)
    expires_at: Mapped[dt.datetime] = mapped_column(Timestamp)
    tries: Mapped[int] = mapped_column(default=0)


class Coupon(Base):
    """One type with limits: 50 uses suit a group, a single use makes a personal code."""

    __tablename__ = "coupons"
    __table_args__ = (
        CheckConstraint("ends_on >= starts_on", name="dates_in_order"),
        CheckConstraint(
            "CASE kind WHEN 'percent' THEN value BETWEEN 1 AND 100"
            " WHEN 'fixed' THEN value > 0 ELSE value = 0 END",
            name="value_fits",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str]  # as it is shown
    key: Mapped[str] = mapped_column(unique=True)  # without hyphens
    kind: Mapped[str] = mapped_column(choice("coupon_kind", "percent", "fixed", "free_delivery"))
    value: Mapped[int]  # percent or cents
    min_order_cents: Mapped[int | None]
    # Both days are included, Nuremberg time.
    starts_on: Mapped[dt.date]
    ends_on: Mapped[dt.date]
    # Empty means no limit.
    max_uses: Mapped[int | None]
    max_uses_per_phone: Mapped[int | None]
    note: Mapped[str | None]  # never shown to customers
    paused: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())


order_number = Sequence("order_number_seq", start=1001, metadata=Base.metadata)


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[int] = mapped_column(
        order_number, server_default=order_number.next_value(), unique=True
    )
    public_code: Mapped[str] = mapped_column(unique=True)
    client_token: Mapped[uuid.UUID] = mapped_column(unique=True)
    source: Mapped[str] = mapped_column(
        choice("source", "website", "website_whatsapp", "whatsapp_chat", "telegram_chat")
    )
    status: Mapped[str] = mapped_column(
        choice("status", "new", "confirmed", "packed", "delivered", "cancelled"), default="new"
    )
    paid: Mapped[bool] = mapped_column(default=False)
    # Taken while the shop was a demo. Orders from before this existed are demo orders.
    demo: Mapped[bool] = mapped_column(server_default=true())
    locale: Mapped[str] = mapped_column(choice("locale", "de", "en"))
    name: Mapped[str]
    phone: Mapped[str] = mapped_column(index=True)
    email: Mapped[str | None]
    address: Mapped[str]
    room: Mapped[str | None]
    note: Mapped[str | None]
    # Empty for guests and after the account was deleted.
    customer_id: Mapped[int | None] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), index=True
    )
    delivery_day_id: Mapped[int] = mapped_column(ForeignKey("delivery_days.id"), index=True)
    payment_method: Mapped[str] = mapped_column(choice("payment_method", "cash", "bank_transfer"))
    delivery_fee_cents: Mapped[int]
    # Copied, so later changes do not alter an order. All empty without a coupon.
    coupon_id: Mapped[int | None] = mapped_column(ForeignKey("coupons.id"), index=True)
    coupon_code: Mapped[str | None]
    coupon_kind: Mapped[str | None]
    coupon_value: Mapped[int | None]
    # Already taken off the totals.
    estimated_discount_cents: Mapped[int] = mapped_column(default=0, server_default="0")
    final_discount_cents: Mapped[int | None]
    estimated_total_cents: Mapped[int]
    final_total_cents: Mapped[int | None]
    created_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())
    updated_at: Mapped[dt.datetime] = mapped_column(
        Timestamp, server_default=func.now(), onupdate=func.now()
    )

    delivery_day: Mapped[DeliveryDay] = relationship()
    items: Mapped[list[OrderItem]] = relationship(back_populates="order", order_by="OrderItem.id")
    notifications: Mapped[list[Notification]] = relationship(
        back_populates="order", order_by="Notification.id"
    )


class OrderItem(Base):
    """Names and prices are copied, so later product changes do not alter an order."""

    __tablename__ = "order_items"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    option_id: Mapped[int] = mapped_column(ForeignKey("product_options.id"))
    name_de: Mapped[str]
    name_en: Mapped[str]
    option_name_de: Mapped[str | None]
    option_name_en: Mapped[str | None]
    pack_amount: Mapped[int]
    pack_unit: Mapped[str] = mapped_column(choice("pack_unit", "g", "ml"))
    unit_price_cents: Mapped[int]
    quantity: Mapped[int]
    copied_category: Mapped[str | None]  # missing in orders from before it existed
    final_weight_g: Mapped[int | None]
    final_price_cents: Mapped[int | None]

    order: Mapped[Order] = relationship(back_populates="items")
    product: Mapped[Product] = relationship()

    @property
    def category(self) -> str:
        return self.copied_category or self.product.category


class AdminSession(Base):
    """Only hashes are stored, so a leaked database does not give access."""

    __tablename__ = "admin_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(unique=True)
    password_mark: Mapped[str]
    expires_at: Mapped[dt.datetime] = mapped_column(Timestamp)


class Message(Base):
    """Sent with the contact form."""

    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    contact: Mapped[str]  # phone number or email address
    text: Mapped[str]
    locale: Mapped[str] = mapped_column(choice("locale", "de", "en"))
    done: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())

    notifications: Mapped[list[Notification]] = relationship(
        back_populates="message", passive_deletes="all"
    )


class Notification(Base):
    """An alert or email about an order or a message. Saved with it, sent afterwards."""

    __tablename__ = "notifications"
    __table_args__ = (
        UniqueConstraint("order_id", "kind"),
        CheckConstraint("num_nonnulls(order_id, message_id) = 1", name="one_subject"),
        Index(
            "ix_notifications_waiting",
            "next_attempt_at",
            postgresql_where=text("status = 'waiting'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"))
    message_id: Mapped[int | None] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(
        choice("kind", "telegram", "alert_email", "confirmation_email")
    )
    status: Mapped[str] = mapped_column(
        choice("notification_status", "waiting", "sent", "failed", "skipped"), default="waiting"
    )
    attempts: Mapped[int] = mapped_column(default=0)
    next_attempt_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())
    last_error: Mapped[str | None]
    sent_at: Mapped[dt.datetime | None] = mapped_column(Timestamp)
    created_at: Mapped[dt.datetime] = mapped_column(Timestamp, server_default=func.now())

    order: Mapped[Order | None] = relationship(back_populates="notifications")
    message: Mapped[Message | None] = relationship(back_populates="notifications")
