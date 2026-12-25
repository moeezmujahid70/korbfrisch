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
SOURCES = {"website": "Website", "website_whatsapp": "Website + WhatsApp"}


def day(date: dt.date, locale: str) -> str:
    dot = "." if locale == "de" else ""
    return f"{DAYS[locale][date.weekday()]}, {date.day}{dot} {MONTHS[locale][date.month - 1]}"


def money(cents: int, locale: str) -> str:
    english = f"{cents // 100:,}.{cents % 100:02}"
    if locale == "en":
        return f"€{english}"
    return english.translate(str.maketrans(",.", ".,")) + " €"


def _marked(text: str) -> str:
    return f"DEMO\n{text}" if settings.demo_mode else text


def new_order(order: Order, locale: str) -> str:
    return _marked(
        NEW_ORDER[locale].format(
            number=f"KF-{order.number}",
            day=day(order.delivery_day.date, locale),
            total=money(order.estimated_total_cents, locale),
            source=SOURCES.get(order.source, order.source),
            link=f"{settings.shop_url}/{locale}/admin/orders/{order.id}",
        )
    )
