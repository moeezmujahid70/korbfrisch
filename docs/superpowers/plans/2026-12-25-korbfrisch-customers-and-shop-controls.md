# Customers and Shop Controls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The founder changes the main shop rules on one page and sees everyone who has registered.

**Architecture:** Five new columns on the single `settings` row. The API applies free delivery and the daily limit when it builds an order, and the browser mirrors the fee for display only. Customers get a read-only admin module, plus deletion that shares its code with the customer's own deletion.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies, one migration.

**Spec:** `docs/superpowers/specs/2026-12-25-korbfrisch-coupons-and-shop-controls-design.md`, sections 5 and 6. Coupons are the next plan.

## Global Constraints

- Everything in `CLAUDE.md` under Rules: whole cents, `Europe/Berlin`, both languages, 360 px, 48 px tap targets, 16 px text.
- "Free delivery from" is compared with the goods before any coupon.
- Cancelled orders do not count towards the limit of a delivery day.
- "Add order" ignores the daily limit, as it already ignores the minimum and the deadline.
- Names, emails and phone numbers never appear in a page or API address, or in a log.
- Existing orders never change when a setting changes.

## Decisions the spec leaves open

- Empty is `null`. "Free delivery from" is 1 to 50,000 cents, the daily limit 1 to 1,000, each notice text at most 200 characters.
- `PUT /api/admin/settings` needs all seven fields, so an outdated form gets a 422 and cannot silently clear the new ones.
- A full day answers `delivery_closed`. The review page already handles that code: it reloads the days and asks for another one.
- `orderable` keeps its meaning (open and before the deadline). `full` is a separate field.
- With a delivery fee of 0 the shop does not advertise free delivery from an amount.
- On Today, `next_day` still includes full days because their deadline matters. `open_days` leaves them out.
- The new page is `/admin/shop`. On a phone, Shop settings and Customers open from Today, like Reports.

## Review Focus

1. Two customers take the last place of a day at the same moment: one order is saved, the other is asked for a new day. (Task 2)
2. An order is sent again after a lost answer, and the day is full by now: the saved order comes back. (Task 2)
3. The founder changes "free delivery from" while someone is at checkout: the order is refused with the new total. (Task 2)
4. A search for `%` or `_` finds only those characters, and `0151 234` finds `+49151234…`. (Task 5)
5. A 200-character notice without spaces does not make the shop scroll sideways at 360 px. (Task 4)

## Tasks

### Task 1: Settings in the API

**Files:**
- Modify: `api/app/models.py` (Settings), `api/app/admin/delivery.py`, `api/app/catalogue.py`
- Create: a migration in `api/migrations/versions/`, after `a53eeba6273f`
- Test: `api/tests/test_admin_delivery.py`, `api/tests/test_catalogue.py`

**Interfaces, produces:**
- `Settings.free_delivery_from_cents: int | None`, `max_orders_per_day: int | None`, `notice_de: str | None`, `notice_en: str | None`, `notice_until: date | None`
- `Settings.delivery_fee_for(goods_cents: int) -> int`
- `GET` and `PUT /api/admin/settings` with these five fields and the two existing ones
- Catalogue `settings` gains `free_delivery_from_cents: int | null` and `notice: {text_de, text_en} | null`. It does not reveal the daily limit

- [ ] **Step 1: Write the failing tests.** Update the two existing settings tests and the exact catalogue test to the new shape, then add:

```python
SETTINGS = {
    "min_order_cents": 3000,
    "delivery_fee_cents": 200,
    "free_delivery_from_cents": None,
    "max_orders_per_day": None,
    "notice_de": None,
    "notice_en": None,
    "notice_until": None,
}


@pytest.mark.parametrize(
    "field,value",
    [
        ("free_delivery_from_cents", 0),
        ("free_delivery_from_cents", 50_001),
        ("max_orders_per_day", 0),
        ("max_orders_per_day", 1001),
        ("notice_de", "x" * 201),
    ],
)
def test_new_settings_limits(admin, shop, field, value):
    assert admin.put("/api/admin/settings", json=SETTINGS | {field: value}).status_code == 422


def test_outdated_form_is_refused(admin, shop):
    body = {"min_order_cents": 3000, "delivery_fee_cents": 200}
    assert admin.put("/api/admin/settings", json=body).status_code == 422


def test_notice_needs_both_languages(admin, shop):
    body = SETTINGS | {"notice_de": "Hallo", "notice_en": "  "}
    assert code(admin.put("/api/admin/settings", json=body)) == (422, "both_languages")


@pytest.mark.parametrize(
    "until,shown", [(None, True), ("2027-01-13", True), ("2027-01-12", False)]
)
def test_notice_ends_after_its_last_day(admin, client, shop, until, shown):
    body = SETTINGS | {"notice_de": "Hallo", "notice_en": "Hello", "notice_until": until}
    assert admin.put("/api/admin/settings", json=body).json() == body
    notice = client.get("/api/catalogue").json()["settings"]["notice"]
    assert notice == ({"text_de": "Hallo", "text_en": "Hello"} if shown else None)
```

- [ ] **Step 2: Run** `cd api && uv run pytest tests/test_admin_delivery.py tests/test_catalogue.py`. Expected: the new tests fail.
- [ ] **Step 3: Add the columns, `delivery_fee_for` (0 from the threshold, otherwise the fee) and the migration.** Generate it with `uv run alembic revision --autogenerate -m "shop controls"`. All five columns are nullable.
- [ ] **Step 4: Extend `ShopSettings` and the catalogue.** Reuse `OptionalText(200)` and `Blankable` from `app.orders`. The new fields have no default. Compare `notice_until` with today in Berlin.
- [ ] **Step 5: Run the same tests.** Expected: pass.
- [ ] **Step 6: Commit** `feat: add free delivery, daily limit and notice to the shop settings`

### Task 2: Free delivery and full days in the API

**Files:**
- Modify: `api/app/delivery.py`, `api/app/orders.py`, `api/app/catalogue.py`, `api/app/admin/delivery.py`, `api/app/admin/orders.py`
- Test: `api/tests/test_orders.py`, `api/tests/test_admin_delivery.py`, `api/tests/test_admin_add_order.py`, `api/tests/test_admin_orders.py`

**Interfaces:**
- Consumes: the `Settings` fields and `delivery_fee_for` from Task 1
- Produces in `app/delivery.py`: `count_orders(session, day_id: int) -> int` (without cancelled, replaces `_count_orders`), `full_days(session, limit: int | None) -> set[int]` (ids of days that have reached the limit, empty without one)
- `full: bool` on `AdminDayOut` and on the days of `GET /api/admin/order-options`, which also gains `free_delivery_from_cents`

- [ ] **Step 1: Write the failing tests** in `test_orders.py`:

```python
def change_shop(session, **values):
    for key, value in values.items():
        setattr(session.get_one(Settings, 1), key, value)
    session.commit()


@pytest.mark.parametrize("start,fee", [(3476, 0), (3477, 200), (None, 200)])
def test_free_delivery_from_an_amount(client, session, valid_order, start, fee):
    change_shop(session, free_delivery_from_cents=start)
    r = client.post("/api/orders", json=valid_order(expected_total_cents=3476 + fee))
    assert r.status_code == 201
    assert r.json()["delivery_fee_cents"] == fee


def test_free_delivery_ended_during_checkout(client, session, valid_order):
    change_shop(session, free_delivery_from_cents=4000)
    r = client.post("/api/orders", json=valid_order(expected_total_cents=3476))
    assert refusal(r) == {"code": "price_changed", "total_cents": 3676}


def test_full_day(client, session, valid_order, make_order):
    change_shop(session, max_orders_per_day=2)
    make_order(status="cancelled")
    make_order()
    body = valid_order()
    assert client.post("/api/orders", json=body).status_code == 201
    assert refusal(client.post("/api/orders", json=valid_order()))["code"] == "delivery_closed"
    # The same order sent again after a lost answer.
    assert client.post("/api/orders", json=body).status_code == 200
    offered = [d["date"] for d in client.get("/api/catalogue").json()["delivery_days"]]
    assert offered[0] == "2027-01-19"


def test_day_is_locked_before_its_orders_are_counted(client, session, valid_order):
    change_shop(session, max_orders_per_day=2)
    seen = []
    listener = lambda conn, cursor, sql, *rest: seen.append(sql)  # noqa: E731
    event.listen(session.get_bind(), "before_cursor_execute", listener)
    try:
        client.post("/api/orders", json=valid_order())
    finally:
        event.remove(session.get_bind(), "before_cursor_execute", listener)
    lock = next(i for i, sql in enumerate(seen) if "delivery_days" in sql and "FOR UPDATE" in sql)
    count = next(i for i, sql in enumerate(seen) if "count(orders.id)" in sql)
    assert lock < count
```

Add to the admin tests:
- `test_founder_can_add_to_a_full_day`: limit 1, one order exists, `POST /api/admin/orders` answers 201.
- `test_add_order_gets_free_delivery`: threshold 3476, the saved fee is 0.
- `test_list_marks_full_days`: limit 1 and one order for 15 January give `full: true, orderable: true` for that day and `full: false` for 19 January, both in the day list and in the order options. After that order is cancelled, `full` is false.
- `test_today_leaves_full_days_out_of_open_days`: limit 1 and one order for 15 January lower `open_days` by one, and `next_day` is still 15 January.

- [ ] **Step 2: Run** `cd api && uv run pytest`. Expected: the new tests fail.
- [ ] **Step 3: Implement.** In `build_order`, load the day with `with_for_update=True` for website orders, then count, and refuse with `delivery_closed` at the limit. Use `shop.delivery_fee_for(subtotal)` for both the total and the saved fee.
- [ ] **Step 4: Run** `uv run pytest && uv run ruff check .`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: apply free delivery and the daily limit to orders`

### Task 3: Shop settings page

**Files:**
- Create: `web/app/[locale]/admin/(panel)/shop/page.tsx`
- Modify: `web/components/admin/shop-settings-form.tsx`, `tab-bar.tsx`, `delivery-day-row.tsx`, `add-order-form.tsx`, the admin Today and Delivery pages, `web/lib/admin/types.ts`, `web/lib/admin/new-order.ts`, both message files, `web/e2e/helpers.ts`
- Test: `web/lib/admin/new-order.test.ts`, `web/e2e/admin.spec.ts`

**Interfaces:**
- Consumes: the settings API from Task 1, `full` and `free_delivery_from_cents` from Task 2
- Produces: `AdminSettings` with all seven fields, `deliveryCents` in the result of `orderTotals`, and `resetShop()` that also resets the five new columns

Copy:

| Key | English | German |
|---|---|---|
| `admin.settings.title` | Shop settings | Shop-Einstellungen |
| `free_delivery_from_cents` | Free delivery from (€) | Kostenlose Lieferung ab (€) |
| `max_orders_per_day` | Most orders per delivery day | Höchstzahl Bestellungen pro Liefertag |
| `empty` | Leave empty to switch it off. | Leer lassen zum Ausschalten. |
| `notice_de` | Notice in the shop (German) | Hinweis im Shop (Deutsch) |
| `notice_en` | Notice in the shop (English) | Hinweis im Shop (Englisch) |
| `notice_until` | Show until (optional) | Anzeigen bis (optional) |
| `admin.delivery.full` | Full. The shop no longer offers this day. | Voll. Der Shop bietet diesen Tag nicht mehr an. |
| `admin.newOrder.dayFull` | This day is full. You can still save the order. | Dieser Tag ist voll. Du kannst die Bestellung trotzdem speichern. |

- [ ] **Step 1: Write the failing tests.** Unit test: with `free_delivery_from_cents: 2897`, the basket `{ "1": 2, "4": 1 }` has `deliveryCents` 0 and `totalCents` 2897; with 2898 it has 200 and 3097. Browser test at 360 px: open `/en/admin`, follow "Shop settings", set the minimum to 25.00, free delivery to 50.00, the limit to 1 and both notices, save, reload, and see the values again. Clearing "Free delivery from" saves `NULL`. With one order for the nearest day, the Delivery page shows "Full."
- [ ] **Step 2: Run** `cd web && pnpm test`. Expected: the unit test fails.
- [ ] **Step 3: Build the page and form.** Use `BackHeader`, `TextField`, `useChange` and `Failure`, as on the Contact & halal page. Empty text becomes `null` for the optional fields. Fields with a wrong value show their error and nothing is sent.
- [ ] **Step 4: Update the other places.** Delivery page: a link replaces the form. Today: a link for phones. `tab-bar.tsx`: an entry in `MORE`. Day row: "passed" wins over "full".
- [ ] **Step 5: Run** `pnpm test && pnpm lint && pnpm typecheck && pnpm e2e e2e/admin.spec.ts`. Expected: pass.
- [ ] **Step 6: Commit** `feat: add a page for all shop settings`

### Task 4: Free delivery and notice in the shop

**Files:**
- Create: `web/components/shop-notice.tsx`
- Modify: `web/lib/api.ts`, `web/lib/fixtures.ts`, `web/lib/basket.ts`, `web/components/minimum-progress.tsx`, `basket-bar.tsx`, `checkout-form.tsx`, the shop layout, the home, delivery and faq pages, both message files
- Test: `web/lib/basket.test.ts`, `web/e2e/order.spec.ts`, `web/e2e/shop-info.spec.ts`

**Interfaces, produces:** `BasketSummary` gains `deliveryCents: number` and `freeDeliveryMissingCents: number | null` (null when off or when the fee is 0). The coupon plan builds on both.

Copy:

| Where | English | German |
|---|---|---|
| Missing amount | {amount} more for free delivery | Noch {amount} bis zur kostenlosen Lieferung |
| Reached | Free delivery reached | Kostenlose Lieferung erreicht |
| Home, delivery and faq pages | Free delivery from {amount} | Kostenlose Lieferung ab {amount} |

- [ ] **Step 1: Write the failing tests:**

```ts
const withFree = (free: number | null, fee = 200) => ({
  ...catalogue,
  settings: { ...catalogue.settings, free_delivery_from_cents: free, delivery_fee_cents: fee },
});
const basket = { [karahi.id]: 2, [muttonCurry.id]: 1, [masala.id]: 1 }; // 3476

test.each([
  [3476, 200, 0, 0],
  [3477, 200, 200, 1],
  [null, 200, 200, null],
  [5000, 0, 0, null],
])("free delivery from %s with a fee of %s", (free, fee, deliveryCents, missing) => {
  const s = summarise(basket, withFree(free, fee));
  expect([s.deliveryCents, s.freeDeliveryMissingCents]).toEqual([deliveryCents, missing]);
  expect(s.totalCents).toBe(3476 + deliveryCents);
});
```

Browser tests at 360 px:
- With free delivery from €34.76 a full order is saved with a fee of 0, and its confirmation page shows the total €34.76.
- A notice appears in the right language on the home and basket pages. With 200 characters and no spaces, `checkPage` still passes.
- A day that fills up while the customer is on the review page: they are asked to choose another day, and nothing is saved.

- [ ] **Step 2: Run** `cd web && pnpm test`. Expected: the new unit tests fail.
- [ ] **Step 3: Implement.** The progress box and basket bar show the minimum order first and free delivery once the minimum is reached. The box also appears when the minimum is 0 but free delivery is on. The checkout uses `summary.deliveryCents`. `ShopNotice` sits below the demo notice, shows plain text only and breaks long words.
- [ ] **Step 4: Run** `pnpm test && pnpm lint && pnpm typecheck && pnpm e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: show free delivery and the shop notice`

### Task 5: Customers in the API

**Files:**
- Create: `api/app/admin/customers.py`, `api/tests/test_admin_customers.py`
- Modify: `api/app/admin/__init__.py`, `api/app/customers.py`, `api/app/account.py`

**Interfaces, produces:**
- `remove_customer(session: Session, customer: Customer) -> None` in `app/customers.py`: deletes the login code and the customer and commits. `account.delete_account` uses it too
- `GET /api/admin/customers` → the first page, without parameters
- `POST /api/admin/customers/search` with `{query: str (at most 100) = "", before: int | null = null}` → the same shape
- Page: `{customers: [{id, name, email, phone, created_at, orders, total_cents}], next: int | null, accounts: bool}`. `accounts` says whether the email service is set up. Newest first, 50 per page
- `GET /api/admin/customers/{id}` → those fields plus `address`, `room`, `payment_method` and `recent: OrderRow[]` (newest 50, cancelled ones included). 404 if unknown
- `DELETE /api/admin/customers/{id}` → 204

- [ ] **Step 1: Write the failing tests:**
  - `test_needs_login`: all four endpoints answer 401 to `client`.
  - `test_list_newest_first_with_totals`: a customer with two normal orders and one cancelled has `orders` 2 and `total_cents` 2 × 2198. One without orders has 0 and 0. A final total replaces the estimate.
  - `test_demo_orders_do_not_count_next_to_real_ones`: one demo and one real order give 1.
  - `test_search`: parametrised over a customer "Alex Muster", `alex@example.com`, `+4915123456789`. Found by `muster`, `ALEX@`, `0151 234`, `+49 151`, `0049151`. Not found by `%`, `_`, `0160`.
  - `test_pages`: 51 customers give 50 and a `next`, and the second page has 1. The same with a query that matches all of them.
  - `test_customer_page`: details, and orders including the cancelled one. An unknown id gives 404.
  - `test_delete_keeps_orders`: 204, the order still exists with `customer_id` null, sessions and the login code are gone, and a second delete gives 404.
- [ ] **Step 2: Run** `cd api && uv run pytest tests/test_admin_customers.py`. Expected: fail.
- [ ] **Step 3: Implement.** Count with the `COUNTS`, `SOLD` and `TOTAL` expressions from `app.admin.reports`. Search with `icontains(query, autoescape=True)` on name and email. For the phone, keep only the digits, remove a leading `0049`, `49` or `0`, and search for the rest if at least 3 digits remain.
- [ ] **Step 4: Run** `uv run pytest && uv run ruff check .`. Expected: all pass, including the existing account deletion tests.
- [ ] **Step 5: Commit** `feat: add registered customers to the admin API`

### Task 6: Customer pages

**Files:**
- Create: `web/app/[locale]/admin/(panel)/customers/page.tsx`, `customers/[id]/page.tsx`, `web/components/admin/customer-list.tsx`, `web/components/admin/delete-customer.tsx`
- Modify: `web/lib/admin/types.ts`, `web/components/admin/tab-bar.tsx`, the admin Today page, both message files
- Test: `web/e2e/admin.spec.ts`

**Interfaces, consumes:** the endpoints from Task 5. Types `CustomerRow`, `CustomerPage` and `CustomerDetail` mirror them.

Copy:

| Key | English | German |
|---|---|---|
| `admin.customers.title` | Customers | Kunden |
| `hint` | Everyone who has logged in. Guests are not listed. | Alle, die sich angemeldet haben. Gäste stehen nicht in der Liste. |
| `off` | Customers cannot log in yet, because the email service is not set up. | Kunden können sich noch nicht anmelden, weil der E-Mail-Dienst nicht eingerichtet ist. |
| `search` | Name, email or phone | Name, E-Mail oder Telefon |
| `none` | No customers found. | Keine Kunden gefunden. |
| `delete` | Delete account | Konto löschen |
| `deleteText` | The saved details are deleted. Orders stay, without a link to the account. | Die gespeicherten Angaben werden gelöscht. Bestellungen bleiben ohne Verbindung zum Konto. |

- [ ] **Step 1: Write the failing browser test** at 360 px: insert a customer and link one order to them. Open Customers from Today, search for the phone number, open the customer, see the order and the WhatsApp link, delete the account after confirming, and land on the empty list. Assert that no address requested during the test contains the name, email or phone number (the `wa.me` link is only checked, not opened). Add both pages to the existing accessibility checks in both languages.
- [ ] **Step 2: Run** `cd web && pnpm e2e e2e/admin.spec.ts`. Expected: fail.
- [ ] **Step 3: Build the pages.** The list follows `OrderList` with "Show more". The search is a form that sends the POST and keeps its text out of the address. Deleting asks in a `Sheet`, like `AccountExit`. The WhatsApp button opens `https://wa.me/{digits}` without a text and is missing without a phone number. Saved details that are empty are left out.
- [ ] **Step 4: Run** `pnpm test && pnpm lint && pnpm typecheck && pnpm e2e`. Expected: all pass.
- [ ] **Step 5: Commit** `feat: add customer pages to the admin panel`

### Task 7: Finish

- [ ] `README.md`: add Shop settings and Customers to the screen table, and correct the Delivery row.
- [ ] `project.md`: add free delivery from an amount, the daily limit, the notice and the customer list to the admin panel in sections 2 and 6.
- [ ] Privacy drafts in `api/app/legal_drafts.py`, German and English: say in the account section that the founder can see the account details and past orders in the admin panel.
- [ ] `CLAUDE.md`: add plan 10, "Customers and shop controls", and plan 11, "Coupons", to the table. Mark the spec as approved.
- [ ] Run every check in `README.md` and look at each new page at 360 px and 1280 px in both languages.
- [ ] Commit `docs: describe customers and shop controls`. Ask before pushing, opening the pull request or deploying. The migration runs with the deployment, and the API has to go live before the website.
