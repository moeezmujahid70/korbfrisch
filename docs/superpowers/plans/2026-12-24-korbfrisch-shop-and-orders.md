# Korbfrisch Shop and Orders Implementation Plan (plan 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-first demo shop in German and English where a customer fills a basket and places an order that is saved in the database, directly or via WhatsApp.

**Architecture:** `web/` (Next.js) renders the shop and forwards `/api/*` to `api/` (FastAPI) through a rewrite, so the browser sees one origin. FastAPI owns all prices, totals and deadlines and stores orders in Postgres. The basket lives in the browser until the order is placed.

**Tech Stack:** Next.js 16, TypeScript, Tailwind, shadcn/ui, next-intl 4, Vitest, Playwright; Python 3.14, uv, FastAPI, SQLAlchemy 2, Alembic, psycopg 3, phonenumbers, pytest; Postgres 18; Railway.

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`
**Visual reference:** `docs/design/mobile-iteration-1.html` (open in a browser; spec section 10 lists where to deviate)

## The three plans

| Plan | Contains | Result |
|---|---|---|
| **1. Shop and orders (this one)** | Shop, basket, checkout, saved orders, both order buttons, demo deployment | A demo to show in dorm groups |
| **2. Admin** | Login, today screen, orders, "Add order", products and prices, images, delivery days, settings | The founder runs it without a developer |
| **3. Alerts, reports, launch** | Telegram and email, butcher list, reports and CSV, legal pages, backups, security check | Ready for the pilot |

Plans 2 and 3 are written when the previous one is finished, against the code that then exists.

## Global Constraints

- Money is whole euro cents (`int`) everywhere. The server ignores browser prices for calculation.
- Deadlines use `Europe/Berlin`. Defaults: delivery Tuesday and Friday, deadline 18:00 the evening before.
- Defaults: minimum order 3000 cents on the item subtotal, delivery fee 200 cents. Both come from the `settings` table, never hard-coded in the web app.
- Languages `de` and `en`, with URLs `/de/...` and `/en/...`. `/` picks by browser language and falls back to `en`. No visible text outside the message files.
- Money shows as `€7.99` in English and `7,99 €` in German. Price per kg appears beside every price.
- Designed at 390 px, works at 360 px. Tap targets at least 48 px, text at least 16 px.
- Colours: aubergine `#4B1E4E`, ink `#261A28`, muted `#5E5060`, cream `#FBF5E8`, sand `#F3EAD8`, line `#EDE1CB`, saffron `#F4A91F`, saffron-soft `#FDECC0`, saffron-ink `#573900`, lilac `#F4E9F2`, field-border `#8A7A87`, WhatsApp `#25D366` with text `#06250F`. WhatsApp green only on WhatsApp buttons.
- Font: Figtree, self-hosted through `next/font`. Card radius 20 px, buttons 28 px, fields 12 px.
- No invented reviews, ratings, certificates or butcher details. Empty fields hide their row.
- The demo shows a "Demo, no real orders" notice, is `noindex`, and must not take real orders until the legal checklist in `project.md` is clear.
- Never log customer names, phones or addresses. Secrets only in environment variables; `.env*` is git-ignored except `.env.example`.
- Use the latest stable versions and commit the lockfiles. Check current docs for Next.js 16 and next-intl 4 rather than relying on memory.

## Review Focus

1. **Price changed after the basket was filled:** the customer sees the new total and must confirm again. Tested in Tasks 3 and 6.
2. **Deadline passes while the customer is typing:** the order is refused, their details stay, and they can pick the next day. Tasks 3 and 6.
3. **Double tap or retry on a weak connection:** one order, same confirmation page. Tasks 3 and 6.
4. **Old basket containing a removed or sold-out item:** the item is marked and can be removed; nothing crashes. Tasks 5 and 6.
5. **Phone typed as `0151 23456789` or a foreign `+92...`:** both accepted and stored in one international format. Task 3.

## File Structure

```text
api/
  app/main.py            app, routers, /api/health
  app/config.py          environment settings
  app/db.py              engine, get_session
  app/models.py          all tables
  app/pricing.py         money rules, no database
  app/delivery.py        delivery days and deadlines, no database
  app/catalogue.py       GET /api/catalogue
  app/orders.py          POST /api/orders, GET /api/orders/{public_code}
  app/seed.py            demo products and delivery days
  migrations/            Alembic
  tests/
web/
  app/[locale]/          layout, page (Home), shop, product/[slug], basket, review, order/[code]
  components/            one file per component
  lib/api.ts             API types and calls
  lib/basket.ts          pure basket logic
  lib/basket-context.tsx basket state and localStorage
  lib/search.ts          product search
  lib/format.ts          money, names, dates
  lib/whatsapp.ts        message and link
  messages/de.json, en.json
  e2e/order.spec.ts
```

---

### Task 1: API, database and demo data

**Files:** Create `.gitignore`, `README.md`, `api/pyproject.toml`, `api/.env.example`, `api/app/{main,config,db,models,seed}.py`, `api/migrations/`, `api/tests/{conftest,test_seed}.py`

**Interfaces — produces:**
- `config.settings`: `database_url: str`, `whatsapp_number: str` (digits only), `demo_mode: bool`
- `db.get_session() -> Iterator[Session]` (FastAPI dependency)
- Tables in `models.py` (all with `id`):
  - `Product`: `slug` unique, `category` (`meat|groceries|masalas|meal_boxes`), `name_de/en`, `description_de/en`, nullable `origin_de/en`, `ingredients_de/en`, `allergens_de/en`, `storage_de/en`, `image_key`; `available`, `hidden`, `sort`
  - `ProductOption`: `product_id`, nullable `name_de/en`, `explanation_de/en`, `pieces`, `serves`; `pack_amount: int`, `pack_unit` (`g|ml`), `pack_approx: bool`, `price_cents`, `available`, `is_default`, `sort`
  - `DeliveryDay`: `date` unique, `deadline_at` (timestamptz), `area`, `is_open`
  - `Settings` (one row): `min_order_cents`, `delivery_fee_cents`
  - `Order`: `number` (Postgres sequence from 1001), `public_code` unique, `client_token` UUID unique, `source` (`website|website_whatsapp|whatsapp_chat`), `status` (`new|confirmed|packed|delivered|cancelled`), `paid`, `locale`, `name`, `phone`, nullable `email`, `address`, nullable `room`, `note`; `delivery_day_id`, `payment_method` (`cash|bank_transfer`), `delivery_fee_cents`, `estimated_total_cents`, nullable `final_total_cents`, `created_at`, `updated_at`
  - `OrderItem`: `order_id`, `product_id`, `option_id`, copied `name_de/en`, `option_name_de/en`, `pack_amount`, `pack_unit`, `unit_price_cents`; `quantity`, nullable `final_weight_g`, `final_price_cents`
- `python -m app.seed` fills demo data and can be run repeatedly

- [ ] **Step 1:** `git init`, add `.gitignore` (`.DS_Store`, `.env*` except `.env.example`, `node_modules`, `.next`, `.venv`, `.playwright-mcp`, test output), commit the existing docs.
- [ ] **Step 2:** Start local Postgres and create `korbfrisch` and `korbfrisch_test`: `brew services start postgresql@18 && createdb korbfrisch && createdb korbfrisch_test`. If another Postgres already uses port 5432, use that one and do not stop it. Create the project with `uv init` and add the dependencies.
- [ ] **Step 3:** Write `conftest.py`: migrate `korbfrisch_test` with Alembic once, roll back after each test, provide `session` and `client` fixtures. It must refuse to run if the database name does not end in `_test`. Write the failing tests:

```python
def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}

def test_seed_twice_gives_same_products(session):
    seed(session); seed(session)
    assert session.scalar(select(func.count(Product.id))) == 6
    rice = session.scalar(select(ProductOption).join(Product).where(Product.slug == "basmati-rice"))
    assert (rice.price_cents, rice.pack_amount) == (1299, 5000)
```

- [ ] **Step 4:** Run `cd api && uv run pytest`. Expected: FAIL, modules missing.
- [ ] **Step 5:** Implement the models, the first migration, `/api/health` and `seed(session: Session) -> None`. Demo products, from `project.md`:

| Slug | Options (default first) | Pack | Cents |
|---|---|---|---|
| `chicken` | karahi, curry, biryani cut | about 1000 g | 799 each |
| `beef` | boneless cubes | about 1000 g | 1499 |
| `mutton` | curry cut | about 1000 g | 1699 |
| `basmati-rice` | unnamed | 5000 g | 1299 |
| `red-lentils` | unnamed | 1000 g | 299 |
| `biryani-masala` | unnamed | 50 g | 179 |

Copy the descriptions, pieces and serves from the design and translate them to German. Leave origin, storage and certificate details empty.
- [ ] **Step 6:** Run `uv run pytest`. Expected: PASS. Write the local setup in `README.md`.
- [ ] **Step 7:** Commit: `feat: add api, database models and demo data`.

### Task 2: Pricing, delivery days and catalogue

**Files:** Create `api/app/{pricing,delivery,catalogue}.py`, `api/tests/{test_pricing,test_delivery,test_catalogue}.py`; modify `api/app/{main,seed}.py`

**Interfaces — produces:**
- `pricing.price_per_kg_cents(price_cents: int, pack_amount: int) -> int`, rounding half up (per litre for `ml`)
- `delivery.deadline_for(day: date) -> datetime` (aware, 18:00 Berlin on the previous day)
- `delivery.upcoming_dates(start: date, count: int) -> list[date]` (Tuesdays and Fridays after `start`)
- `delivery.is_orderable(day: DeliveryDay, now: datetime) -> bool` (open and `now < deadline_at`)
- `GET /api/catalogue` → `{products, delivery_days, settings}`. Products hold `options` with `price_per_kg_cents`; hidden products are left out, unavailable ones stay with `available: false`. `delivery_days` holds only orderable days as `{id, date, deadline_at}`, earliest first. `settings` holds `{min_order_cents, delivery_fee_cents, whatsapp_number, demo_mode}`.

- [ ] **Step 1:** Write the failing tests:

```python
@pytest.mark.parametrize("price,pack,expected", [(799, 1000, 799), (1299, 5000, 260), (179, 50, 3580)])
def test_price_per_kg(price, pack, expected):
    assert price_per_kg_cents(price, pack) == expected

def test_deadline_is_18h_berlin_in_winter_and_summer():
    assert deadline_for(date(2027, 1, 12)).astimezone(UTC) == datetime(2027, 1, 11, 17, 0, tzinfo=UTC)
    assert deadline_for(date(2027, 3, 30)).astimezone(UTC) == datetime(2027, 3, 29, 16, 0, tzinfo=UTC)

def test_upcoming_dates():
    assert upcoming_dates(date(2027, 1, 10), 3) == [date(2027, 1, 12), date(2027, 1, 15), date(2027, 1, 19)]

def test_day_closes_exactly_at_deadline():
    day = DeliveryDay(date=date(2027, 1, 12), deadline_at=deadline_for(date(2027, 1, 12)), is_open=True)
    assert is_orderable(day, day.deadline_at - timedelta(seconds=1))
    assert not is_orderable(day, day.deadline_at)
```

Also `test_catalogue_hides_hidden_products`, `test_catalogue_keeps_unavailable_products` and `test_catalogue_leaves_out_closed_and_past_days`, each asserting on the returned slugs or dates.
- [ ] **Step 2:** Run `uv run pytest`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Provide the current time as a FastAPI dependency `get_now() -> datetime` in `delivery.py`, so tests can override it. Extend the seed to add the next 8 delivery days if missing.
- [ ] **Step 4:** Run `uv run pytest`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add catalogue, unit prices and delivery deadlines`.

### Task 3: Saving orders

**Files:** Create `api/app/orders.py`, `api/tests/test_orders.py`; modify `api/app/main.py`

**Interfaces — produces:**
- `POST /api/orders` with `{client_token, source: "website"|"website_whatsapp", locale, name, phone, email?, address, room?, note?, delivery_day_id, payment_method, items: [{option_id, quantity}], expected_total_cents, website?}`. `website` is the hidden spam field.
- Success: `201` with `OrderOut = {public_code, number: "KF-1001", source, status, delivery_date, payment_method, items, delivery_fee_cents, estimated_total_cents}`. A repeated `client_token` returns `200` with the first order.
- Refused: `409` with `{"detail": {"code", "option_ids"?, "total_cents"?}}`. Codes, checked in this order: `delivery_closed`, `unavailable`, `below_minimum`, `price_changed`.
- `GET /api/orders/{public_code}` → `OrderOut`, or `404`. It never returns name, phone, email, address or note.

- [ ] **Step 1:** Write the failing tests. `valid_order(**changes)` is a fixture for 2 chicken karahi, 1 mutton, 1 masala, with `expected_total_cents=3676`:

```python
def test_order_is_saved_with_server_total(client, valid_order):
    r = client.post("/api/orders", json=valid_order())
    assert r.status_code == 201
    assert r.json()["estimated_total_cents"] == 3676
    assert r.json()["number"].startswith("KF-")

def test_same_token_creates_one_order(client, session, valid_order):
    body = valid_order()
    a, b = client.post("/api/orders", json=body), client.post("/api/orders", json=body)
    assert (a.status_code, b.status_code) == (201, 200)
    assert a.json()["public_code"] == b.json()["public_code"]
    assert session.scalar(select(func.count(Order.id))) == 1

def test_changed_price_is_refused_with_new_total(client, session, valid_order):
    body = valid_order()
    raise_price(session, "mutton", 1799)
    r = client.post("/api/orders", json=body)
    assert r.status_code == 409
    assert r.json()["detail"] == {"code": "price_changed", "total_cents": 3776}

@pytest.mark.parametrize("typed,stored", [("0151 23456789", "+4915123456789"), ("+92 300 1234567", "+923001234567")])
def test_phone_is_stored_internationally(client, session, valid_order, typed, stored):
    client.post("/api/orders", json=valid_order(phone=typed))
    assert session.scalar(select(Order.phone)) == stored
```

Also, each asserting the status and code: `test_order_after_deadline_is_refused`, `test_unavailable_option_is_refused_with_its_id`, `test_unknown_or_hidden_option_is_unavailable`, `test_subtotal_2999_is_below_minimum_and_3000_is_accepted`, `test_quantity_must_be_1_to_20` (422), `test_invalid_phone_is_422`, `test_filled_spam_field_saves_nothing` (400), `test_too_many_orders_from_one_ip_is_429`, `test_public_order_has_no_personal_data`, `test_later_price_change_does_not_change_saved_order`.
- [ ] **Step 2:** Run `uv run pytest tests/test_orders.py`. Expected: FAIL with 404.
- [ ] **Step 3:** Implement. Use `secrets.token_urlsafe(16)` for `public_code`. Check for an existing `client_token` before all other checks, and rely on its unique constraint for simultaneous requests: on conflict, roll back and return the existing order. Merge repeated `option_id`s. Rate limit in memory by the `X-Real-IP` header, 30 orders per 10 minutes, because a whole dorm can share one IP address. This works for one API instance, which is all version 1 runs.
- [ ] **Step 4:** Run `uv run pytest`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: save orders with server-side checks`.

### Task 4: Web foundation and Home

**Files:** Create `web/` (Next.js app), `web/app/[locale]/{layout,page}.tsx`, `web/components/{header,language-switch,delivery-banner,steps,category-grid,product-card,sticky-bar,footer,demo-notice}.tsx`, `web/lib/{api,format}.ts`, `web/messages/{de,en}.json`, `web/lib/format.test.ts`, `web/messages/messages.test.ts`

**Interfaces**
- Consumes: `GET /api/catalogue`
- Produces:
  - `api.ts`: types `Catalogue`, `Product`, `ProductOption`, `DeliveryDay`, `ShopSettings`, `Order`, `OrderRequest`, matching the API field names; `getCatalogue(): Promise<Catalogue>`
  - `format.ts`: `formatMoney(cents: number, locale: Locale): string`, `formatDay(isoDate: string, locale: Locale): string`, `formatDeadline(iso: string, locale: Locale): string`, `itemName(product: Product, option: ProductOption, locale: Locale): string`
  - `<ProductCard product action>` with an `action` slot, `<StickyBar>` with safe-area padding

- [ ] **Step 1:** Scaffold with `pnpm create next-app`, add next-intl, shadcn/ui and Vitest. Put the colours in the Tailwind theme, load Figtree and add the rewrite `/api/:path*` → `${API_URL}/api/:path*`. Server components call `API_URL` directly, without caching.
- [ ] **Step 2:** Write the failing tests:

```ts
// normalise non-breaking spaces before comparing
expect(formatMoney(799, "en")).toBe("€7.99");
expect(formatMoney(799, "de")).toBe("7,99 €");
expect(formatDay("2027-01-12", "en")).toBe("Tuesday, 12 January");
expect(formatDay("2027-01-12", "de")).toBe("Dienstag, 12. Januar");
expect(formatDeadline("2027-01-11T17:00:00Z", "en")).toBe("Monday 11 January, 6 pm");
expect(formatDeadline("2027-01-11T17:00:00Z", "de")).toBe("Montag, 11. Januar, 18 Uhr");
expect(itemName(chicken, karahi, "en")).toBe("Chicken, karahi cut");
expect(itemName(rice, riceOption, "en")).toBe("Basmati rice");
```

`messages.test.ts` asserts that `de.json` and `en.json` have identical keys and no empty values.
- [ ] **Step 3:** Run `pnpm vitest run`. Expected: FAIL.
- [ ] **Step 4:** Implement the helpers, header, footer and Home to match boards "1 Home" and "1 Home, full page". Show `<DemoNotice>` and `noindex` when `demo_mode` is true. Deviate as spec section 10 says: "Order online or on WhatsApp", no Meal boxes while that category is empty, no trust rows without real information. With no open delivery day, the banner says "No delivery day is open right now". If the API is unreachable, show an error page with a retry button. Products without a photo show the sand placeholder with the product name.
- [ ] **Step 5:** Run `pnpm vitest run && pnpm lint && pnpm build`. Expected: PASS. Compare Home with the design at 390 px and check that 360 px has no sideways scrolling, in both languages.
- [ ] **Step 6:** Commit: `feat: add web app with home page in German and English`.

### Task 5: Basket, shop and product pages

**Files:** Create `web/lib/{basket.ts,basket.test.ts,basket-context.tsx,search.ts,search.test.ts}`, `web/app/[locale]/shop/page.tsx`, `web/app/[locale]/product/[slug]/page.tsx`, `web/components/{shop-list,quantity-stepper,cut-sheet,basket-bar}.tsx`; modify `header.tsx`, `product-card.tsx`

**Interfaces — produces:**
- `type Basket = Record<string, number>` (option id → quantity)
- `setQuantity(basket: Basket, optionId: number, quantity: number): Basket` (0 removes, maximum 20)
- `type BasketLine = {optionId: number; product?: Product; option?: ProductOption; quantity: number; lineCents: number; orderable: boolean}`
- `summarise(basket: Basket, catalogue: Catalogue): {lines: BasketLine[]; count: number; subtotalCents: number; totalCents: number; missingCents: number; canCheckout: boolean}`. Lines that cannot be ordered stay in the list but are not counted.
- `parseBasket(raw: string | null): Basket` (bad data gives an empty basket)
- `useBasket(): {basket: Basket; ready: boolean; setQuantity(optionId: number, quantity: number): void; clear(): void}`, stored in `localStorage["korbfrisch.basket"]`
- `searchProducts(products: Product[], query: string): Product[]` in `search.ts`, ignoring case

- [ ] **Step 1:** Write the failing tests:

```ts
const s = summarise({ [karahi.id]: 2, [muttonCurry.id]: 1, [masala.id]: 1 }, catalogue);
expect([s.count, s.subtotalCents, s.totalCents, s.missingCents]).toEqual([4, 3476, 3676, 0]);
expect(s.canCheckout).toBe(true);
expect(summarise({ [masala.id]: 1 }, catalogue).missingCents).toBe(2821);
const old = summarise({ "99999": 1, [masala.id]: 1 }, catalogue);
expect(old.lines.find(l => l.optionId === 99999)?.orderable).toBe(false);
expect(old.canCheckout).toBe(false);
expect(parseBasket("{broken")).toEqual({});
expect(setQuantity({ "1": 1 }, 1, 0)).toEqual({});
expect(setQuantity({}, 1, 50)).toEqual({ "1": 20 });
expect(searchProducts(catalogue.products, "hähnchen").map(p => p.slug)).toEqual(["chicken"]);
expect(searchProducts(catalogue.products, "CHICKEN").map(p => p.slug)).toEqual(["chicken"]);
```

- [ ] **Step 2:** Run `pnpm vitest run`. Expected: FAIL.
- [ ] **Step 3:** Implement the basket logic, then search across German and English names, descriptions and cut names.
- [ ] **Step 4:** Build Shop, Product and the cut sheet to match boards 2, 3 and 4. The card's `+` adds the default option. The cut sheet appears only for products with more than one option, and each option shows its own price per kg. Sold-out items show the badge and no `+`. Use the shadcn drawer so focus and the Escape key work. An unknown product shows a "not found" page with a link to the shop.
- [ ] **Step 5:** Run `pnpm vitest run && pnpm lint && pnpm build`. Expected: PASS. Check that the basket survives a reload and compare with the design.
- [ ] **Step 6:** Commit: `feat: add shop, product pages and basket`.

### Task 6: Checkout, review and confirmation

**Files:** Create `web/app/[locale]/{basket,review}/page.tsx`, `web/app/[locale]/order/[code]/page.tsx`, `web/components/{basket-lines,minimum-progress,checkout-form,delivery-day-sheet,review-order,order-confirmation}.tsx`, `web/lib/{whatsapp,checkout,submit-order}.ts` with matching `.test.ts` files; modify `web/lib/api.ts`

**Interfaces — produces:**
- `whatsappUrl(phone: string, order: Order, locale: Locale): string`
- `type CheckoutDraft = {name, phone, email, address, room, note: string; deliveryDayId: number | null; paymentMethod: "cash" | "bank_transfer"; clientToken: string}`, kept in `sessionStorage`
- `validateDraft(d: CheckoutDraft): Partial<Record<keyof CheckoutDraft, MessageKey>>`
- `submitOrder(req: OrderRequest): Promise<{ok: true; order: Order} | {ok: false; code: "delivery_closed" | "unavailable" | "below_minimum" | "price_changed" | "too_many" | "invalid" | "network"; optionIds?: number[]; totalCents?: number}>`

- [ ] **Step 1:** Write the failing tests:

```ts
const url = new URL(whatsappUrl("4915100000000", order, "en"));
expect(url.origin + url.pathname).toBe("https://wa.me/4915100000000");
expect(url.searchParams.get("text")).toBe(
  "Hello Korbfrisch! I placed order KF-1042.\nDelivery: Friday, 15 January\nEstimated total: €36.76");
expect(new URL(whatsappUrl("4915100000000", order, "de")).searchParams.get("text")).toBe(
  "Hallo Korbfrisch! Ich habe die Bestellung KF-1042 aufgegeben.\nLieferung: Freitag, 15. Januar\nVoraussichtlicher Gesamtbetrag: 36,76 €");
expect(Object.keys(validateDraft({ ...draft, name: " ", phone: "", address: "" })).sort()).toEqual(["address", "name", "phone"]);
```

For `submitOrder`, mock `fetch` and assert that each 409 code, 422 → `invalid`, 429 → `too_many` and a failed request → `network` map correctly.
- [ ] **Step 2:** Run `pnpm vitest run`. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers. Create `clientToken` when the draft starts, keep it for retries after `network`, and replace it after a successful order.
- [ ] **Step 4:** Build the basket page to match boards 5, with phone (required) and email (optional) after the name. The earliest orderable day is preselected. Below the minimum, show how much is missing and disable "Review order". Show errors beside their fields and move focus to the first one. Empty basket: a short message and a "Shop now" button.
- [ ] **Step 5:** Build the review page to match board 6, with "Order now" first and "Order via WhatsApp" second. Hide the WhatsApp button if `whatsapp_number` is empty. Both are disabled while sending. Handle refusals without losing the customer's details:

| Code | What the customer sees |
|---|---|
| `price_changed` | Refreshed prices, the new total, and a request to confirm again |
| `delivery_closed` | The delivery day sheet with refreshed days |
| `unavailable` | Back to the basket, with the item marked and a remove button |
| `below_minimum` | Back to the basket with the missing amount |
| `network`, `too_many`, `invalid` | A message on the page and the buttons enabled again |

- [ ] **Step 6:** Build the confirmation page: order number, "This is a request until we confirm it", items, day, total, next steps and a WhatsApp button (hidden if `whatsapp_number` is empty). After "Order via WhatsApp" it opens with `?wa=1`, starts the WhatsApp link once, then removes `wa` from the address so going back does not reopen it. The page says the order is saved even if WhatsApp did not open. Clear the basket only after success.
- [ ] **Step 7:** Run `pnpm vitest run && pnpm lint && pnpm build`. Expected: PASS.
- [ ] **Step 8:** Commit: `feat: add checkout, order review and confirmation`.

### Task 7: Full order tests and accessibility

**Files:** Create `web/playwright.config.ts`, `web/e2e/order.spec.ts`; modify `README.md`

**Interfaces — consumes:** the running web app and API, using `korbfrisch_test` with fresh demo data

- [ ] **Step 1:** Configure Playwright for a 360 × 740 touch screen, starting both servers itself. Block requests to `wa.me` and record their address instead.
- [ ] **Step 2:** Write these tests:
  - `direct order in German`: add 2 chicken, 1 mutton and 1 masala, check out, see `KF-` and `36,76 €`, basket is empty
  - `WhatsApp order in English`: the order is saved, and the recorded link contains the order number but not "chicken", the name or the address
  - `price change needs a second confirmation`: change the price in the database on the review page, see the new total, confirm, order saved
  - `closed day keeps details`: close the day on the review page, choose another, name and address are still filled
  - `double tap makes one order`: delay the response, tap twice, one row in the database
  - `sold-out item in an old basket can be removed`
  - `no page scrolls sideways at 360 px`, for every page in both languages
  - `no serious accessibility problems`, using `@axe-core/playwright` on every page
- [ ] **Step 3:** Run `pnpm playwright test`. Fix what fails in the task's own files and add a unit test for each logic bug found. Expected at the end: all PASS.
- [ ] **Step 4:** Commit: `test: cover full orders on a small phone`.

### Task 8: Demo on Railway

**Files:** Create `api/railway.json`, `web/railway.json`, `docs/deploy.md`

> Creating Railway services costs money and puts the demo online. Get the founder's go-ahead before Step 2, and do not touch any existing Railway project.

- [ ] **Step 1:** API: run `alembic upgrade head` before each deployment, start uvicorn on `::` and `$PORT`, health check `/api/health`, one instance. Web: `next build` and `next start`. Set `API_URL` on the web service before its build, because the rewrite is fixed at build time.
- [ ] **Step 2:** Create a **new** Railway project `korbfrisch` in EU West (Amsterdam) with Postgres, `api` (private network only) and `web` (public). Set `DEMO_MODE=true` and the WhatsApp number. Without a business number, leave it empty: the web app then hides both WhatsApp buttons.
- [ ] **Step 3:** Run the seed once. Demo delivery days last about four weeks; `docs/deploy.md` explains how to run it again.
- [ ] **Step 4:** Check on a real phone: the demo notice shows, `robots` is `noindex`, one test order in each language succeeds, and the API has no public address. Delete the test orders.
- [ ] **Step 5:** Commit: `chore: add Railway deployment for the demo`.
