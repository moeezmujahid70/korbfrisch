"""Sends messages to Telegram and the email service.

The Telegram token is part of the address, so addresses, error texts and answers are never
logged or passed on.
"""

import logging

import httpx2

from app import texts
from app.config import settings
from app.models import Notification
from app.notifications import SendError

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


def send(row: Notification, http: httpx2.Client | None = None) -> None:
    if http is None:
        with httpx2.Client(timeout=10) as http:
            return send(row, http)
    if row.kind == "telegram":
        send_telegram(texts.new_order(row.order, settings.alert_language), http)
