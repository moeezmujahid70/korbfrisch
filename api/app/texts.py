"""Alert and email texts. They never contain names, phones, addresses or items."""

import datetime as dt

from app.config import settings
from app.models import Order

DAYS = {
    "de": "Montag Dienstag Mittwoch Donnerstag Freitag Samstag Sonntag".split(),
    "en": "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(),
}
MONTHS = {
    "de": (
        "Januar Februar März April Mai Juni Juli August September Oktober November Dezember"
    ).split(),
    "en": (
        "January February March April May June July August September October November December"
    ).split(),
}
NEW_ORDER = {
    "de": "Neue Bestellung {number}\nLieferung: {day}\nSumme: {total}\nÜber: {source}\n{link}",
    "en": "New order {number}\nDelivery: {day}\nTotal: {total}\nFrom: {source}\n{link}",
}
NEW_MESSAGE = {"de": "Neue Nachricht im Kontaktformular", "en": "New message from the contact form"}
CONFIRMED = {
    "de": (
        "Deine Bestellung {number} ist bestätigt",
        ("Lieferung", "Gesamt", "Zahlung"),
        "Deine Bestellung ansehen",
    ),
    "en": (
        "Your order {number} is confirmed",
        ("Delivery", "Total", "Payment"),
        "View your order",
    ),
}
LOGIN_CODE = {
    "de": (
        "Dein Code: {code}",
        "Dein Code für Korbfrisch",
        (
            "Er gilt 10 Minuten. Gib ihn nur auf unserer Website ein.",
            "Wenn du keinen Code angefordert hast, kannst du diese E-Mail ignorieren.",
        ),
    ),
    "en": (
        "Your code: {code}",
        "Your code for Korbfrisch",
        (
            "It is valid for 10 minutes. Only enter it on our website.",
            "If you did not ask for a code, you can ignore this email.",
        ),
    ),
}
ESTIMATED = {"de": " (voraussichtlich)", "en": " (estimated)"}
PAYMENTS = {
    "de": {"cash": "Bar", "bank_transfer": "Überweisung"},
    "en": {"cash": "Cash", "bank_transfer": "Bank transfer"},
}
SOURCES = {"website": "Website", "website_whatsapp": "Website + WhatsApp"}


def day(date: dt.date, locale: str) -> str:
    dot = "." if locale == "de" else ""
    return f"{DAYS[locale][date.weekday()]}, {date.day}{dot} {MONTHS[locale][date.month - 1]}"


def money(cents: int, locale: str) -> str:
    english = f"{cents // 100:,}.{cents % 100:02}"
    if locale == "en":
        return f"€{english}"
    return english.translate(str.maketrans(",.", ".,")) + " €"


def _marked(order: Order, text: str) -> str:
    return f"DEMO\n{text}" if order.demo else text


def new_order(order: Order, locale: str) -> str:
    return _marked(
        order,
        NEW_ORDER[locale].format(
            number=f"KF-{order.number}",
            day=day(order.delivery_day.date, locale),
            total=money(order.estimated_total_cents, locale),
            source=SOURCES.get(order.source, order.source),
            link=f"{settings.shop_url}/{locale}/admin/orders/{order.id}",
        ),
    )


def alert_subject(order: Order, locale: str) -> str:
    title = NEW_ORDER[locale].split("\n")[0].format(number=f"KF-{order.number}")
    return _marked(order, title).replace("\n", " ")


def message_subject(locale: str) -> str:
    return NEW_MESSAGE[locale]


def new_message(locale: str) -> str:
    return f"{NEW_MESSAGE[locale]}\n{settings.shop_url}/{locale}/admin/messages"


def confirmation_parts(order: Order) -> tuple[str, list[tuple[str, str]], str, str]:
    """Title, facts with their labels, and the text and address of the link."""
    locale = order.locale
    final = order.final_total_cents
    total = money(order.estimated_total_cents if final is None else final, locale)
    title, labels, link_text = CONFIRMED[locale]
    values = (
        day(order.delivery_day.date, locale),
        total + ESTIMATED[locale] if final is None else total,
        PAYMENTS[locale][order.payment_method],
    )
    return (
        title.format(number=f"KF-{order.number}"),
        list(zip(labels, values, strict=True)),
        link_text,
        f"{settings.shop_url}/{locale}/order/{order.public_code}",
    )


def confirmation(order: Order) -> tuple[str, str]:
    """Subject and text for the customer, in the language of the order."""
    title, facts, link_text, link = confirmation_parts(order)
    lines = "\n".join(f"{label}: {value}" for label, value in facts)
    text = f"{title}.\n{lines}\n\n{link_text}:\n{link}\n\nKorbfrisch"
    return _marked(order, title).replace("\n", " "), _marked(order, text)


def login_code(code: str, locale: str) -> tuple[str, str]:
    """Subject and text of the email with the login code."""
    subject, title, notes = LOGIN_CODE[locale]
    return subject.format(code=code), f"{title}: {code}\n\n" + "\n".join(notes)
