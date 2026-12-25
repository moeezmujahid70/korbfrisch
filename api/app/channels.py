"""Sends messages to Telegram and the email service.

The Telegram token is part of the address, so addresses, error texts and answers are never
logged or passed on.
"""

import html
import logging
from functools import partial

import httpx2
from sqlalchemy.orm import object_session

from app import email_design, texts
from app.config import settings
from app.models import Notification
from app.notifications import SendError, Skip

# These log every address.
for name in ("httpx2", "httpcore", "httpcore2"):
    logging.getLogger(name).setLevel(logging.WARNING)


def post(http: httpx2.Client, url: str, **options) -> httpx2.Response:
    try:
        return http.post(url, **options)
    except httpx2.TimeoutException:
        raise SendError("timeout") from None
    except httpx2.TransportError:
        raise SendError("network") from None


def send_telegram(text: str, http: httpx2.Client) -> None:
    chat_id: str | int = settings.telegram_chat_id
    for _ in range(2):
        response = post(
            http,
            f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage",
            json={
                "chat_id": chat_id,
                "text": text,
                "link_preview_options": {"is_disabled": True},
            },
        )
        if response.is_success:
            return
        try:
            parameters = response.json().get("parameters") or {}
        except ValueError, AttributeError:
            parameters = {}
        # Telegram gives a group a new ID when it grows or gets certain settings.
        if "migrate_to_chat_id" not in parameters:
            break
        chat_id = parameters["migrate_to_chat_id"]
    raise SendError(f"http_{response.status_code}", parameters.get("retry_after"))


def _as_html(text: str) -> str:
    lines = (html.escape(line) for line in text.split("\n"))
    return "<br>\n".join(
        f'<a href="{line}">{line}</a>' if line.startswith("https://") else line for line in lines
    )


def send_email(
    to: str, subject: str, text: str, http: httpx2.Client, design: str | None = None
) -> None:
    """Through Brevo: https://developers.brevo.com/reference/sendtransacemail"""
    response = post(
        http,
        settings.shop_email_url,
        headers={"api-key": settings.shop_email_key},
        json={
            "sender": {"name": "Korbfrisch", "email": settings.shop_email_from},
            "to": [{"email": to}],
            "subject": subject,
            "textContent": text,
            "htmlContent": design or f"<html><body><p>{_as_html(text)}</p></body></html>",
        },
    )
    if not response.is_success:
        wait = response.headers.get("x-sib-ratelimit-reset", "")
        limited = response.status_code == 429 and wait.isdigit()
        raise SendError(f"http_{response.status_code}", int(wait) if limited else None)


def send(row: Notification, http: httpx2.Client | None = None) -> None:
    if http is None:
        with httpx2.Client(timeout=10) as http:
            return send(row, http)
    order, language = row.order, settings.alert_language
    if order is None:
        subject, text = texts.message_subject(language), texts.new_message(language)
    else:
        subject, text = texts.alert_subject(order, language), texts.new_order(order, language)
    if row.kind == "telegram":
        deliver = partial(send_telegram, text)
    elif row.kind == "alert_email":
        deliver = partial(send_email, settings.shop_alert_email, subject, text)
    else:
        if order.status not in ("confirmed", "packed") or not order.email:
            raise Skip
        deliver = partial(
            send_email,
            order.email,
            *texts.confirmation(order),
            design=email_design.confirmation(order),
        )
    if session := object_session(row):
        session.commit()  # ends the transaction before waiting for the network
    deliver(http)
