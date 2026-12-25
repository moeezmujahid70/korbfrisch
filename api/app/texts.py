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
        "Lieferung: {day}\nGesamt: {total}\nZahlung: {payment}\n\n"
        "Deine Bestellung ansehen:\n{link}\n\nKorbfrisch",
    ),
    "en": (
        "Your order {number} is confirmed",
        "Delivery: {day}\nTotal: {total}\nPayment: {payment}\n\n"
        "View your order:\n{link}\n\nKorbfrisch",
    ),
}
LOGIN_CODE = {
    "de": (
        "Dein Code: {code}",
        "Dein Code für Korbfrisch: {code}\n\nEr gilt 10 Minuten. Gib ihn nur auf unserer Website "
        "ein.\nWenn du keinen Code angefordert hast, kannst du diese E-Mail ignorieren.",
    ),
    "en": (
        "Your code: {code}",
        "Your code for Korbfrisch: {code}\n\nIt is valid for 10 minutes. Only enter it on our "
        "website.\nIf you did not ask for a code, you can ignore this email.",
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


def confirmation(order: Order) -> tuple[str, str]:
    """Subject and text for the customer, in the language of the order."""
    locale = order.locale
    final = order.final_total_cents
    total = money(order.estimated_total_cents if final is None else final, locale)
    title, text = CONFIRMED[locale]
    title = title.format(number=f"KF-{order.number}")
    text = text.format(
        day=day(order.delivery_day.date, locale),
        total=total + ESTIMATED[locale] if final is None else total,
        payment=PAYMENTS[locale][order.payment_method],
        link=f"{settings.shop_url}/{locale}/order/{order.public_code}",
    )
    return _marked(order, title).replace("\n", " "), _marked(order, f"{title}.\n{text}")


def login_code(code: str, locale: str) -> tuple[str, str]:
    """Subject and text of the email with the login code."""
    subject, text = LOGIN_CODE[locale]
    return subject.format(code=code), text.format(code=code)
