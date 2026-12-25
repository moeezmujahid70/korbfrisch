"""Finds the ID of the Telegram group and sends a test: python -m app.telegram_setup"""

import getpass
from collections.abc import Callable

import httpx2

from app.channels import post, send_telegram
from app.config import settings
from app.notifications import SendError


def find_groups(updates: list[dict]) -> dict[int, str]:
    groups: dict[int, str] = {}
    replaced = set()
    for update in updates:
        event = update.get("message") or update.get("my_chat_member") or {}
        chat = event.get("chat", {})
        if chat.get("type") in ("group", "supergroup"):
            groups[chat["id"]] = chat.get("title", "")
        if "migrate_to_chat_id" in event:
            replaced.add(chat["id"])
    return {id: title for id, title in groups.items() if id not in replaced}


def run(token: str, http: httpx2.Client, choose: Callable[[str], str]) -> None:
    try:
        response = post(http, f"https://api.telegram.org/bot{token}/getUpdates")
        if response.status_code in (401, 404):
            raise SystemExit("Telegram does not know this token. Copy it again from @BotFather.")
        if not response.is_success:
            raise SendError(f"http_{response.status_code}")
        groups = list(find_groups(response.json()["result"]).items())
        if not groups:
            raise SystemExit(
                "The bot is in no group yet. Send /start in your group and run this again."
            )
        for index, (_, title) in enumerate(groups, 1):
            print(f"{index}. {title}")
        answer = choose("Number of the group for order alerts: ").strip()
        if not answer.isdigit() or not 1 <= int(answer) <= len(groups):
            raise SystemExit("That number is not in the list.")
        settings.telegram_bot_token = token
        settings.telegram_chat_id = str(groups[int(answer) - 1][0])
        send_telegram("Korbfrisch alerts work.", http)
    except SendError as error:
        if error.code in ("timeout", "network"):
            raise SystemExit("No connection to Telegram. Try again later.") from None
        raise SystemExit(f"Telegram refused this: {error.code}") from None
    print("\nA test message is in your group. Now set these three together in Railway, on api:")
    print("TELEGRAM_BOT_TOKEN=the token you just entered")
    print(f"TELEGRAM_CHAT_ID={settings.telegram_chat_id}")
    print("SHOP_URL=the public address of the shop, starting with https://")


if __name__ == "__main__":
    with httpx2.Client(timeout=10) as client:
        run(getpass.getpass("Bot token (stays hidden): ").strip(), client, input)
