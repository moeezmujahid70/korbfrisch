# Korbfrisch Alerts and Butcher List Implementation Plan (plan 3 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The founder hears about every website order within seconds, and gets one added-up meat list per delivery day.

**Architecture:** Each alert is a row in a `notifications` table, saved in the same transaction as the order, so no order can exist without its alert. A background thread in the API sends waiting rows over HTTPS and retries failures. The butcher list is calculated from saved orders whenever it is opened.

**Tech Stack:** As before. `httpx2`, so far only used in tests, becomes a normal dependency for calling Telegram and the email service.

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`, sections 3, 4 and 5

## What comes later

- Plan 4: legal pages, required product details, own domain, demo mode off, launch
- Plan 5: reports and CSV export

## Decisions made here (change them if you disagree)

| Decision | Reason |
|---|---|
| The Telegram bot only sends. It never reads or answers messages | The spec excludes a bot that reads messages, and a bot that cannot act on orders is no risk if its token leaks |
| Orders added by hand send no alert | The founder has just typed them in |
| Alerts are in one language, set by `ALERT_LANGUAGE`, default English | They go to the team only |
| Email goes through Brevo's HTTPS API, behind one function | Railway blocks SMTP on the Hobby plan. Brevo is a French company and has a free plan with 300 emails a day. Free emails carry a "Sent with Brevo" note. Changing the service later means changing one function |
| Email stays off until a domain and account exist. Telegram works without them | A sender needs its own verified domain |
| The confirmation email holds number, day, total, payment and a link to the order. No item list | Same content as the WhatsApp message, and nothing personal if it reaches a wrong address |
| The butcher list counts confirmed, packed and delivered orders | With "confirmed" only, the list would shrink while packing. New orders are not counted, but the screen says how many are waiting |
| The list can be printed and copied. There is no "send by WhatsApp" button | Project rule: WhatsApp messages never list items |
| No fifth tab. The list opens from "Today" and from each delivery day | Five tabs are too narrow at 360 px |

## Global Constraints

- All constraints from plans 1 and 2 still apply, among them whole cents, `Europe/Berlin`, German and English message files, 48 px tap targets, 16 px text, 360 px, `no-store` and login on every `/api/admin/*` endpoint, 409 with `{"code": ...}` for refusals.
- Telegram and alert emails contain only: order number, delivery day, total, source, link to the order in the admin panel. Never items, names, phones or addresses.
- An order is saved even if every alert fails. No request waits for Telegram or the email service.
- The Telegram token is part of the request address. Never log or store request addresses, exception texts or answers from Telegram or Brevo. Store only a short code: `timeout`, `network`, `http_<status>`.
- Secrets only in environment variables: `TELEGRAM_BOT_TOKEN`, `SHOP_EMAIL_KEY`.
- While `DEMO_MODE` is on, every alert and email starts with `DEMO`.
- Migrations must work while the previous version is still serving: new columns are nullable or have a server default.
- Tests never call Telegram or Brevo. They use a fake transport.
- Write the failing test first. Commit after each task.

## Review Focus

1. **Telegram is down or the token is wrong when an order arrives:** the order is saved, the customer notices nothing, "Today" shows the problem, and the alert goes out once it is fixed. Tasks 2, 3 and 5.
2. **The API restarts or two versions overlap during a deployment:** no alert is lost, and two senders never take the same row. A crash right after sending may cause one duplicate, never a missing alert. Task 2.
3. **An order is confirmed, set back, confirmed again, or cancelled before the email went out:** the customer gets at most one confirmation and none for a cancelled order. Task 4.
4. **A product or cut is renamed, or its pack size changes, between two orders for the same day:** the butcher list adds up equal packs and never mixes 1 kg with 500 g packs. Task 6.
5. **The Telegram group is upgraded to a supergroup, which changes its ID:** the alert still arrives. Task 3.

## File map

```text
api/app/notifications.py       creating rows, claiming, retry times, background thread
api/app/channels.py            send_telegram, send_email
api/app/texts.py               alert and email texts, German and English
api/app/telegram_setup.py      command that finds the group ID and sends a test
api/app/admin/alerts.py        failed alerts, "Try again"
api/app/admin/butcher.py       butcher list
web/app/[locale]/admin/(panel)/butcher/page.tsx
web/components/admin/{alert-problems,butcher-list}.tsx
web/lib/admin/butcher.ts       text for copying
```

---

### Task 1: Three fixes from the last review

**Files:** Modify `api/app/models.py`, `api/app/orders.py`, `api/app/admin/{orders,products}.py`, one migration, `web/lib/admin/types.ts`, `web/components/admin/{product-form,product-row}.tsx`, Today page, message files. Test: `api/tests/test_admin_{orders,products}.py`, `web/e2e/admin.spec.ts`.

**Interfaces — produces:**
- `order_items.copied_category: str | None`, filled by `build_order`. `OrderItem.category` returns it, or the product's category for older rows
- `products.version: int`, server default 1. `AdminProductOut.version`. `PUT /api/admin/products/{id}` requires `version`; `PUT` and `PATCH` raise it by 1, photo changes do not
- `Today.overdue: list[OrderRow]`: status confirmed or packed, delivery day before today in Berlin

- [ ] **Step 1: Write failing API tests**
  - `test_category_stays_after_product_moves`: move mutton to groceries; the existing order still reports `meat`; an item with `copied_category = None` reports the product's category
  - `test_stale_product_is_refused`: load version 1, `PATCH available=false`, then `PUT` with version 1 gives 409 `product_changed`, and the product is still sold out
  - `test_new_product_needs_no_version`: `POST` still gives 201
  - `test_overdue`: a packed order for yesterday is listed even when paid; delivered, cancelled and today's orders are not
- [ ] **Step 2:** `cd api && uv run pytest -q tests/test_admin_orders.py tests/test_admin_products.py`. Expected: the new tests FAIL
- [ ] **Step 3:** Implement. The migration fills `copied_category` for existing rows from their products
- [ ] **Step 4:** Run all API tests. Expected: PASS
- [ ] **Step 5:** Web: an "Overdue ({count})" section above "Deliver today", hidden when empty. Text for `product_changed`: "This product was changed on another device. Reload the page before you edit it." The form keeps what was typed. The product form sends `version`
- [ ] **Step 6:** Browser test: two pages open the same product, one marks it sold out, the other's save is refused. Expected: PASS
- [ ] **Step 7:** Commit `fix: keep categories, refuse stale product edits, show overdue orders`

### Task 2: Alert queue

**Files:** Create `api/app/notifications.py`, one migration, `api/tests/test_notifications.py`. Modify `api/app/{models,config,main,orders}.py`, `api/tests/conftest.py`.

**Interfaces — produces:**
- Table `notifications`: `order_id`, `kind` (`telegram`, `alert_email`, `confirmation_email`), `status` (`waiting`, `sent`, `failed`, `skipped`), `attempts` default 0, `next_attempt_at`, `last_error: str | None`, `sent_at`, `created_at`. Unique on (`order_id`, `kind`)
- `config`: `telegram_bot_token`, `telegram_chat_id`, `shop_alert_email`, `shop_email_key`, `shop_email_from`, `shop_url`, all `str = ""`; `alert_language: Literal["de", "en"] = "en"`; `send_alerts: bool = True`. A token without chat ID, an API key without `shop_email_from`, or either without `shop_url` stops the start with a clear message
- `add_order_alerts(order: Order) -> None`: adds one row per configured channel
- `SendError(code: str, retry_after: int | None = None)`
- `send_due(session: Session, now: datetime, send: Callable[[Notification], None]) -> int`
- `RETRY_AFTER = [60, 300, 1800, 7200, 21600]` seconds. After the sixth failed attempt the status is `failed`

- [ ] **Step 1: Write failing tests**
  - `test_website_order_creates_alerts`: both website sources create one row per configured channel; `POST /api/admin/orders` creates none; with nothing configured there are none
  - `test_same_order_twice_creates_one_alert`: same `client_token` twice, one row
  - `test_failed_alert_is_retried`: with `SendError("timeout")` the row is waiting, `attempts == 1`, `next_attempt_at == now + 60 s`, and a run 59 s later sends nothing
  - `test_gives_up_after_six_tries`: status `failed`, `last_error == "timeout"`
  - `test_retry_after_is_respected`: `SendError("http_429", retry_after=400)` waits 400 s
  - `test_two_senders_do_not_share_a_row`: two real connections; while one has claimed a row, the other's `send_due` returns 0
  - `test_unexpected_error_does_not_stop_the_queue`: the first row raises `ValueError`, the second is still sent, and the log has no exception text
  - `test_half_configured_is_refused`
- [ ] **Step 2:** Run them. Expected: FAIL
- [ ] **Step 3:** Implement. Claim one row at a time with `FOR UPDATE SKIP LOCKED`, count the attempt and set the next time, **commit, then send**, then store the result. So nothing is locked while waiting for the network, and a crash leads to a retry
- [ ] **Step 4:** Start one daemon thread in FastAPI's `lifespan` when `send_alerts` is on and a channel is configured. It checks every 5 seconds, survives a lost database connection and stops within one second at shutdown. Tests set `SEND_ALERTS=false`
- [ ] **Step 5:** Run all API tests. Expected: PASS. Commit `feat: queue alerts with each order`

### Task 3: Telegram

**Files:** Create `api/app/{channels,texts,telegram_setup}.py`, `api/tests/test_telegram.py`. Modify `api/app/notifications.py`, `api/pyproject.toml`, `api/.env.example`.

**Interfaces — produces:**
- `texts.new_order(order: Order, locale: str) -> str`
- `channels.send_telegram(text: str, http: httpx2.Client) -> None`, raises `SendError`
- `python -m app.telegram_setup`

- [ ] **Step 1: Write failing tests**
  - `test_alert_text`, exact English text while in demo mode:

    ```text
    DEMO
    New order KF-1042
    Delivery: Friday, 15 January
    Total: €36.76
    From: Website
    https://shop.example/en/admin/orders/7
    ```

    and the German one with `36,76 €` and `Freitag, 15. Januar`
  - `test_alert_has_nothing_personal`: name, phone, address, note, email and item names of the order are not in the text
  - `test_timeout_and_errors`: a timeout gives `timeout`, 401 gives `http_401`, 429 with `parameters.retry_after = 30` gives `retry_after == 30`
  - `test_group_became_supergroup`: a 400 with `parameters.migrate_to_chat_id` is sent again to the new ID in the same attempt
  - `test_token_never_appears`: token not in the log, `last_error` or the text of `SendError`, for each error above
- [ ] **Step 2:** Run them. Expected: FAIL
- [ ] **Step 3:** Implement `POST https://api.telegram.org/bot<token>/sendMessage` with `chat_id`, `text` and link previews off. Timeout 10 s. Turn off `httpx2`'s own request logging, because it prints addresses
- [ ] **Step 4:** Setup command: asks for the token without showing it, calls `getUpdates`, lists the groups it finds as "name: ID", lets the founder pick one, sends "Korbfrisch alerts work." and prints the `TELEGRAM_CHAT_ID` line. With no group found it says: "Send /start in your group and run this again."
- [ ] **Step 5:** Run all API tests. Expected: PASS. Commit `feat: send new orders to Telegram`

### Task 4: Email

**Files:** Modify `api/app/{channels,texts,notifications}.py`, `api/app/admin/orders.py`. Create `api/tests/test_email.py`.

**Interfaces — produces:**
- `channels.send_email(to: str, subject: str, text: str, http: httpx2.Client) -> None`
- `texts.confirmation(order: Order) -> tuple[str, str]`: subject and text in the order's language
- `add_confirmation(session: Session, order: Order) -> None`, called when an order becomes confirmed

- [ ] **Step 1: Write failing tests**
  - `test_alert_email_has_the_telegram_text`
  - `test_confirming_sends_one_email`: new → confirmed → new → confirmed creates one row
  - `test_no_email_address_no_row`, also when email is not configured
  - `test_cancelled_before_sending`: status `skipped`, nothing sent
  - `test_confirmation_text` in German and English: number, day, current total, payment, link `/{locale}/order/{public_code}`; no name, phone, address or items
- [ ] **Step 2:** Run them. Expected: FAIL
- [ ] **Step 3:** Read Brevo's current documentation for `POST https://api.brevo.com/v3/smtp/email`, then implement it as plain text email. Use the real path of the confirmation page
- [ ] **Step 4:** Run all API tests. Expected: PASS. Commit `feat: send alert and confirmation emails`

### Task 5: Alert problems on Today

**Files:** Create `api/app/admin/alerts.py`, `web/components/admin/alert-problems.tsx`. Modify `api/app/admin/{__init__,orders}.py`, Today page, `web/lib/admin/types.ts`, message files. Test: `api/tests/test_admin_alerts.py`, `web/e2e/admin.spec.ts`.

**Interfaces — produces:**
- `Today.alerts: {"ready": bool, "problems": [{"order_id", "number", "kind", "final": bool}]}`. A problem is a `failed` row, or a waiting one after 2 failed attempts
- `POST /api/admin/alerts/retry -> {"retried": int}`: sets these rows to `waiting`, attempts 0, due now

- [ ] **Step 1:** Failing API tests: one failure is not shown, two are, a sent one disappears, retry makes failed rows due, both need a login
- [ ] **Step 2:** Implement until they pass
- [ ] **Step 3:** On Today, above everything else: "An alert could not be sent for KF-1042." with a link to each order and a "Try again" button. If Telegram is not set up: "Order alerts are off. Check this page for new orders."
- [ ] **Step 4:** Browser test with a failed row in the database: the message shows, "Try again" removes it. Expected: PASS
- [ ] **Step 5:** Commit `feat: show alert problems in the admin panel`

### Task 6: Butcher list

**Files:** Create `api/app/admin/butcher.py`, `api/tests/test_butcher.py`, butcher page, `web/components/admin/butcher-list.tsx`, `web/lib/admin/butcher.ts` with test. Modify `api/app/admin/__init__.py`, Today page, `delivery-day-row.tsx`, message files.

**Interfaces — produces:** `GET /api/admin/butcher-list?delivery_day_id=ID` →

```json
{"date": "2027-01-15", "orders": 9, "waiting": 2, "total_g": 14500,
 "lines": [{"name_de": "", "name_en": "", "option_name_de": null, "option_name_en": null,
            "pack_amount": 1000, "packs": 12, "total_g": 12000}]}
```

- [ ] **Step 1: Write failing tests**
  - `test_adds_up_by_product_and_cut`: orders with 2 and 3 packs of the same cut give one line with 5 packs and 5000 g; another cut gives its own line
  - `test_only_meat_of_this_day`: no groceries, no other days
  - `test_status`: confirmed, packed and delivered count; new raises only `waiting`; cancelled counts nowhere
  - `test_lines_are_named_as_ordered`: the names copied into the order are used, so a cut that is edited later gives its own line
  - `test_changed_pack_size_gives_two_lines`
  - `test_no_customer_details`; `test_unknown_day` gives 404
- [ ] **Step 2:** Run them. Expected: FAIL. Then implement, grouped by product, cut and pack size, ordered as in the shop
- [ ] **Step 3:** Page: day, "{count} new orders are not included. Confirm them first." with a link, one row per line ("12 × 1 kg" and "12 kg"), total weight, "Print" and "Copy list". The print view hides header, tabs and buttons and fits one A4 page with 20 lines
- [ ] **Step 4:** Copied text, tested in both languages:

  ```text
  Korbfrisch, Friday, 15 January
  Mutton, curry cut: 12 × 1 kg = 12 kg
  Beef, boneless cubes: 5 × 500 g = 2.5 kg
  Total: 14.5 kg
  ```
- [ ] **Step 5:** Links: "Butcher list" on Today for the nearest delivery day from today on that has orders, and on every delivery day row
- [ ] **Step 6:** Browser test: confirm an order, open the list, totals match. Expected: PASS. Commit `feat: add butcher list`

### Task 7: Full check and release

- [ ] **Step 1:** Extend the accessibility and 360 px checks to the butcher list and to Today with alert problems, in both languages
- [ ] **Step 2:** Run all API tests, web tests, lint, type check and `pnpm e2e`. Expected: PASS
- [ ] **Step 3:** Final review of the whole branch by a fresh reviewer, then fix what matters
- [ ] **Step 4:** Update `README.md`, `docs/deploy.md` (new variables, Telegram setup) and the plan table in `CLAUDE.md`. Open the pull request
- [ ] **Step 5: Stop and ask before going live.** With approval: merge, set `SHOP_URL` and `ALERT_LANGUAGE`, deploy `api`, then `web`
- [ ] **Step 6:** The founder runs the setup command and enters `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Railway themselves, both in one change
- [ ] **Step 7:** On the live site: place one test order, check that the alert arrives and its link opens the order, then cancel it. Check that the `api` logs contain neither the token nor customer details

## What the founder prepares

1. **Telegram bot:** in Telegram, open @BotFather (with the blue tick), send `/newbot`, choose a name and a username ending in `bot`. Store the token in a password manager.
2. **Private group:** create one, for example "Korbfrisch orders", add the bot and send `/start` there. The bot needs no admin rights.
3. **Email, later:** a domain, then a Brevo account with that domain verified. Nothing else waits for this.
