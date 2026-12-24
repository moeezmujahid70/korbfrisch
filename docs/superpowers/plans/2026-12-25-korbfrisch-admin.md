# Korbfrisch Admin Implementation Plan (plan 2 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The founder runs orders, products, prices, photos and delivery days from a phone, without a developer.

**Architecture:** Screens live at `/[locale]/admin` in the existing Next.js app. Pages are server components that read from FastAPI and pass the session cookie on; changes go from the browser to `/api/admin/*` through the existing rewrite, then the page refreshes. FastAPI checks the login on every admin endpoint. Photos go to a private bucket and are served by the API.

**Tech Stack:** As in plan 1, plus argon2-cffi (password), Pillow and pillow-heif (photos), boto3 (bucket).

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`, sections 3, 4 and 6

## What moves to plan 3

Telegram and email alerts, the confirmation email, failed alerts on Today, butcher list, reports with CSV, legal pages.

## Decisions made here (change them if you disagree)

| Decision | Reason |
|---|---|
| "Confirm" and "Message customer" are two taps. The spec has one | Phones block WhatsApp from opening after a save, and a failed save must not tell the customer "confirmed" |
| "Add order" ignores the minimum and the deadline but shows a warning | The founder has already agreed it in the chat |
| Products and cuts are hidden, never deleted | Old orders keep pointing to them |
| Order search is by order number only | Names typed into a URL would end up in hosting logs |
| Packed price more than 10% above the estimate shows a warning, not a block | The rule is still open in the spec |
| The admin panel is in German and English like the shop | Project rule |
| One password without user names | The spec asks for one login |

## Global Constraints

- All constraints from plan 1 still apply: whole cents, prices calculated on the server, `Europe/Berlin`, German and English message files, price per kg beside prices, 48 px tap targets, 16 px text, works at 360 px, plan 1 colours and fonts.
- Every `/api/admin/*` endpoint except login needs a valid session and answers with `Cache-Control: no-store`. Admin pages are always `noindex`.
- No customer name, phone or address in logs, URLs or error messages. The only exception is the phone number inside a `wa.me` link.
- WhatsApp messages contain no items, names, phones or addresses.
- An order's total is `final_total_cents` if set, otherwise `estimated_total_cents`. Screens say which one is shown.
- Refusals are 409 with `{"code": ...}`, as in plan 1.
- Write the failing test first. Commit after each task. Read `web/node_modules/next/dist/docs/` before using a Next.js API.

## Review Focus

1. **Two phones change the same order:** the second change is refused and the screen shows the current status. Task 2.
2. **Session expires while a form is open:** the founder is told to log in, and an order being added is not lost. Tasks 1 and 4.
3. **Price typed as `7,99`, `7.99` or `1.299`:** the first two work. The third is refused, never saved as €1.30. Task 5.
4. **Phone photo that is sideways, HEIC, very large or contains the GPS location:** it is upright, small and without location, or there is a clear message. Task 6.
5. **Hiding the default cut or the last visible cut:** the shop always has exactly one visible default, and baskets holding a hidden cut do not break. Task 5.

## File map

```text
api/app/security.py            password check, sessions, login route, require_admin
api/app/limits.py              RateLimiter, moved out of orders.py
api/app/images.py              photo processing, storage, public image route
api/app/admin/__init__.py      router with require_admin; includes the files below
api/app/admin/orders.py        today, list, detail, status, paid, final weights, add order
api/app/admin/products.py      products and cuts
api/app/admin/delivery.py      delivery days, minimum order, delivery fee
web/app/[locale]/admin/login/page.tsx
web/app/[locale]/admin/(panel)/layout.tsx, page.tsx (Today)
web/app/[locale]/admin/(panel)/orders/, orders/new/, orders/[id]/
web/app/[locale]/admin/(panel)/products/, products/new/, products/[id]/, delivery/
web/components/admin/          one file per component
web/lib/admin/                 types, server reads, browser calls, money input
web/e2e/admin.spec.ts
```

---

### Task 1: Login and admin shell

**Files:** Create `api/app/{security,limits}.py`, `api/app/admin/__init__.py`, one migration, `api/tests/test_security.py`, `web/lib/admin/{server,client}.ts`, login page, panel layout, `web/components/admin/{login-form,tab-bar}.tsx`. Modify `api/app/{config,models,orders,main}.py`, `api/tests/conftest.py`, `api/.env.example`, message files.

**Interfaces — produces:**
- `limits.RateLimiter(max_events: int, window_seconds: int)` with `allows`, `record`, `clear`; a lock makes it thread-safe
- `config`: `admin_password_hash: str = ""`, `cookie_secure: bool = True`
- Table `admin_sessions`: `token_hash` unique, `password_mark`, `expires_at`. Only SHA-256 hashes are stored
- `security.require_admin` (FastAPI dependency, 401 `{"code": "login_required"}`)
- `POST /api/admin/login {password}` → 204 and cookie; `POST /api/admin/logout` → 204; `GET /api/admin/session` → 204
- `python -m app.security` asks twice for a password of at least 12 characters and prints the hash
- Test fixture `admin`: a logged-in `TestClient`
- Web: `adminGet<T>(path): Promise<T>` for server pages (401 redirects to login), `adminSend(method, path, body): Promise<{ok: true, data} | {ok: false, code, ...details}>` for the browser

- [ ] **Step 1: Write the failing tests**

```python
def test_every_admin_route_needs_login(client):
    # walks app.routes, so routes added later are covered too
    for method, path in admin_routes(exclude={"/api/admin/login"}):
        assert client.request(method, path).status_code == 401, path

def test_login_sets_safe_cookie(client): ...
    # 204; cookie has HttpOnly, Secure, SameSite=lax, Path=/, Max-Age=2592000 (30 days)
def test_wrong_password(client): ...              # 401 {"code": "wrong_password"}
def test_no_password_configured(client): ...      # 503 {"code": "not_configured"}, never lets anyone in
def test_sixth_wrong_try_is_blocked(client): ...  # 5 per 15 minutes per X-Real-IP, then 429, also for the right password
def test_expired_session(client, session): ...    # 401
def test_changing_the_password_ends_sessions(client): ...   # password_mark no longer matches: 401
def test_logout_ends_session_on_server(admin): ...          # the old cookie value gives 401
def test_admin_answers_are_not_cached(admin): ...           # Cache-Control: no-store
```

- [ ] **Step 2:** Run `cd api && uv run pytest tests/test_security.py`. Expected: FAIL, module missing.
- [ ] **Step 3:** Implement it with argon2's `PasswordHasher`, a cookie named `kf_admin` holding `secrets.token_urlsafe(32)`, and `password_mark` = SHA-256 of `admin_password_hash`. Move `RateLimiter` and keep the existing order limit of 30 per 600 seconds.
- [ ] **Step 4:** Run `uv run pytest`. Expected: PASS, including all plan 1 tests.
- [ ] **Step 5:** Build the login page and panel shell: header with "Korbfrisch Admin", language switch and log out; bottom tabs Today, Orders, Products, Delivery. The panel layout calls `/api/admin/session` first. After login, return to the page asked for, only if that path starts with `/` followed by `de/admin` or `en/admin`; test this function in Vitest with `//evil.com` and `/en/shop`.
- [ ] **Step 6:** Run `cd web && pnpm test && pnpm lint && pnpm typecheck`. Expected: PASS. Commit: `feat: add admin login`.

### Task 2: Orders API

**Files:** Create `api/app/admin/orders.py`, `api/tests/test_admin_orders.py`. Modify `api/app/{models,orders}.py`.

**Interfaces — produces:**
- `GET /api/admin/today` → `{new_orders, deliveries, unpaid: {count, total_cents, orders}, next_day, open_days}`. `unpaid` covers confirmed, packed and delivered orders. `deliveries` are today's in Berlin time, without cancelled ones
- `GET /api/admin/orders?status=&source=&paid=&delivery_day_id=&number=&before=` → `{orders, next}`; newest first, 50 per page, `before` is an order id. `number` accepts `1042` and `KF-1042`
- `GET /api/admin/orders/{id}` → everything, including customer details and items
- `PATCH /api/admin/orders/{id}/status {from, to}` → the order; 409 `status_changed` with the current `status` if `from` is out of date
- `PATCH /api/admin/orders/{id}/paid {paid}` → the order
- `PUT /api/admin/orders/{id}/final {items: [{item_id, final_weight_g, final_price_cents}]}` → the order
- `orders.final_price_cents(unit_price_cents: int, pack_amount: int, weight_g: int) -> int`, rounding half up
- Public `OrderOut` gains `final_total_cents`. It still contains no customer details

Allowed status changes: `new → confirmed → packed → delivered`, one step back to correct a mistake, any except delivered `→ cancelled`, and `cancelled → new`. Others: 409 `not_allowed`.

- [ ] **Step 1: Write the failing tests**

```python
@pytest.mark.parametrize("unit, pack, grams, expected", [
    (1699, 1000, 1000, 1699),
    (1699, 1000, 1080, 1835),   # 1834.92
    (799, 1000, 950, 759),      # 759.05
    (1299, 5000, 5000, 1299),
])
def test_final_price(unit, pack, grams, expected): ...

def test_stale_status_change_is_refused(admin, order): ...  # new→confirmed, then again from "new": 409, status "confirmed"
def test_status_rules(admin, order): ...                    # every pair of the 5 statuses against the rule above
def test_final_weight_sets_total(admin, order): ...         # weighed items + estimates for the rest + delivery fee
def test_typed_price_beats_weight(admin, order): ...
def test_clearing_all_weights_returns_to_estimate(admin, order): ...  # final_total_cents is None
def test_final_item_from_other_order_is_refused(admin, order): ...    # 422, nothing saved
def test_today_uses_berlin_date(admin, order): ...          # 23:30 UTC on 14 Jan counts as 15 Jan
def test_unpaid_uses_final_total_and_skips_cancelled(admin, order): ...
def test_filters_combine_and_pages_do_not_overlap(admin): ...         # 60 orders: 50 + 10, no repeats
def test_public_order_has_no_customer_details(client, order): ...
```

- [ ] **Step 2:** Run `uv run pytest tests/test_admin_orders.py`. Expected: FAIL with 404s.
- [ ] **Step 3:** Implement. A status change is one `UPDATE ... WHERE id = :id AND status = :from`, so two phones cannot both win. A weight without a typed price is priced with `final_price_cents(...)`. A weight applies to the whole line, not to each pack.
- [ ] **Step 4:** Run `uv run pytest && uv run ruff check .`. Expected: PASS. Commit: `feat: add admin orders api`.

### Task 3: Today and order screens

**Files:** Create Today, order list and order detail pages, `web/components/admin/{order-row,order-filters,status-actions,paid-switch,final-weights}.tsx`, `web/lib/admin/{types,money,message}.ts` with tests. Modify `web/components/order-confirmation.tsx`, `web/lib/api.ts`, message files.

**Interfaces:**
- Consumes: Task 2 endpoints, `adminGet`, `adminSend`, `Sheet`, `StickyBar`, `formatMoney`, `formatDay`
- Produces: `parseEuro(text: string): number | null`, `customerMessageUrl(order: AdminOrder): string`

- [ ] **Step 1: Write the failing Vitest tests**

```ts
test.each([["7,99", 799], ["7.99", 799], ["12", 1200], ["0,5", 50], [" 7,99 € ", 799],
  ["1.299", null], ["1,299", null], ["-3", null], ["", null], ["abc", null],
])("parseEuro(%s) is %s", (text, cents) => expect(parseEuro(text)).toBe(cents));

test("customer message uses the customer's language and has no personal details", () => {
  const url = customerMessageUrl(order); // locale "de", phone "+4915123456789"
  expect(url).toMatch(/^https:\/\/wa\.me\/4915123456789\?text=/);
  const text = decodeURIComponent(url.split("text=")[1]);
  expect(text).toContain("KF-1042");
  for (const secret of [order.name, order.address, order.phone, order.items[0].name_de])
    expect(text).not.toContain(secret);
});
```

Message, German and English:

```text
Korbfrisch: Deine Bestellung KF-1042 ist bestätigt.
Lieferung: Freitag, 1. Januar
Gesamt: 36,76 € (voraussichtlich)
Zahlung: Bar

Korbfrisch: Your order KF-1042 is confirmed.
Delivery: Friday, 1 January
Total: €36.76 (estimated)
Payment: Cash
```

"(voraussichtlich)" and "(estimated)" disappear once a final total exists.

- [ ] **Step 2:** Run `pnpm test`. Expected: FAIL. Implement both functions. Expected: PASS.
- [ ] **Step 3:** Build the screens.
  - **Today:** new orders first, then today's deliveries, unpaid with total, next deadline. A warning appears when fewer than 3 delivery days are open.
  - **Orders:** rows with number, name, day, total, status, source and paid; filter sheet; "Show more"; "Add order" button. Filters live in the URL as ids and statuses only.
  - **Order:** call button, WhatsApp button, address with a map link, note, items, totals. The sticky bar holds the next step ("Confirm", "Packed", "Delivered"). After confirming, "Message customer" appears. "One step back" and "Cancel order" sit lower; cancelling asks first.
  - **Weights:** one weight field per meat line, calculated price shown and editable, total against the estimate, warning above 110%.
- [ ] **Step 4:** The public order page shows the current state instead of always saying "request": confirmed, packed, delivered or cancelled, plus the final total once set.
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm typecheck`. Expected: PASS. Check the screens at 360 px in both languages with screenshots. Commit: `feat: add today and order screens`.

### Task 4: Add order

**Files:** Modify `api/app/orders.py`, `api/app/admin/orders.py`, `api/tests/test_admin_orders.py`. Create `web/app/[locale]/admin/(panel)/orders/new/page.tsx`, `web/components/admin/add-order-form.tsx`, `web/lib/admin/new-order.ts` with a test. Modify message files.

**Interfaces — produces:**
- `orders.OrderFields`: base model with the fields shared by `OrderIn` and `AdminOrderIn`
- `build_order(session, data, now, *, by_admin: bool = False) -> Order`
- `GET /api/admin/order-options` → products that are not hidden, and delivery days from today on, including closed ones and ones past their deadline
- `POST /api/admin/orders` → 201 and the order; `source` defaults to `whatsapp_chat` and may also be `website` or `website_whatsapp`

- [ ] **Step 1: Write the failing tests**

```python
def test_add_order_defaults_to_whatsapp_chat(admin, shop): ...      # status "new", source "whatsapp_chat"
def test_add_order_below_minimum_and_after_deadline(admin, shop): ...  # 201
def test_add_order_still_calculates_prices(admin, shop): ...        # wrong expected total: 409 price_changed
def test_add_order_refuses_hidden_product(admin, shop): ...         # 409 unavailable
def test_add_order_allows_sold_out_product(admin, shop): ...        # 201
def test_add_order_twice_with_same_token(admin, shop): ...          # one order
def test_customer_rules_unchanged(client, shop): ...                # below minimum and past deadline: 409
```

- [ ] **Step 2:** Run them. Expected: FAIL. Implement; the new endpoint reuses the double-submission handling from `create_order` and skips the customer rate limit. Expected: PASS.
- [ ] **Step 3:** Build the form: product search with quantity steppers, customer fields, language of the customer, day, payment, source, live total, warnings for minimum and deadline. The draft stays in `sessionStorage` until saved, so a login in between loses nothing, and is cleared on save and on log out. Vitest: `parseNewOrder(raw)` returns an empty draft for broken data, and changed content gets a new token.
- [ ] **Step 4:** Run all API and web checks. Expected: PASS. Commit: `feat: add orders by hand`.

### Task 5: Products and prices

**Files:** Create `api/app/admin/products.py`, one migration, `api/tests/test_admin_products.py`, product pages, `web/components/admin/{product-row,product-form,option-fields}.tsx`. Modify `api/app/{models,catalogue,orders}.py`, message files.

**Interfaces — produces:**
- `ProductOption.hidden: bool`, default false
- `GET /api/admin/products` → all products including hidden ones; `GET /api/admin/products/{id}`
- `POST /api/admin/products` → 201; `PUT /api/admin/products/{id}`: the full product with `options: [{id?, ...}]`; list order becomes `sort`
- `PATCH /api/admin/products/{id} {available?, hidden?}` for the quick switches in the list
- `slugify(name_en: str, taken: set[str]) -> str`, adding `-2`, `-3` when taken. A slug never changes later, so shared links keep working

- [ ] **Step 1: Write the failing tests**

```python
def test_create_product_appears_in_shop(admin, client): ...
def test_slug(...): ...                       # "Lamb Chops!" → "lamb-chops"; taken → "lamb-chops-2"; "鸡" → "product"
def test_new_price_keeps_old_order(admin, order): ...               # order total and item price unchanged
def test_switching_default_cut(admin, shop): ...                    # 200, exactly one default
def test_invalid_options_are_refused(admin, shop): ...              # none visible, no default, two defaults, hidden default: 422
def test_leaving_out_an_existing_cut_is_refused(admin, shop): ...   # 409 option_missing, nothing deleted
def test_option_of_other_product_is_refused(admin, shop): ...       # 422
def test_hidden_cut_not_in_shop_and_not_orderable(admin, client, shop): ...  # order: 409 unavailable
def test_price_limits(admin, shop): ...       # 0 and 100001 cents: 422; pack amount 0: 422
def test_seed_does_not_undo_admin_changes(admin, session, shop): ...  # price, hidden and names stay after seed()
```

- [ ] **Step 2:** Run them. Expected: FAIL. Implement. When the default changes, set all `is_default` to false and flush before setting the new one, because of the unique index `uq_product_options_one_default`. Expected: PASS.
- [ ] **Step 3:** Build the screens.
  - **List:** photo, name, price, price per kg, and switches "Available" and "Shown in shop".
  - **Form:** names and descriptions in both languages (required), category, cuts with price, pack size, unit, "about" weight, pieces and serves. Origin, ingredients, allergens and storage sit in a section "More details" and may stay empty. Prices use `parseEuro`, and price per kg updates while typing.
  - Leaving with unsaved changes asks first, using a `Sheet` inside the panel and the browser's own warning on reload.
- [ ] **Step 4:** Playwright check that a basket holding a now hidden cut shows it as unavailable and can be repaired (goes into `admin.spec.ts` in Task 8). Run all API and web checks. Expected: PASS. Commit: `feat: manage products and prices`.

### Task 6: Photos

**Files:** Create `api/app/images.py`, `api/tests/test_images.py`, `web/components/admin/photo-field.tsx`. Modify `api/app/{config,main}.py`, `api/app/admin/products.py`, `api/.env.example`, `.gitignore` (`api/uploads/`), `web/components/{product-photo,product-card,product-detail,basket-lines}.tsx`, message files.

**Interfaces — produces:**
- `images.process(data: bytes) -> dict[str, bytes]` with keys `small` (400 px wide) and `large` (1200 px wide), both WebP, never enlarged; raises `BadImage`
- `images.Storage` with `put(name: str, data: bytes)` and `get(name: str) -> bytes | None`; `FolderStorage` for local use and tests, `BucketStorage` when `PHOTO_BUCKET` is set
- `config`: `s3_endpoint`, `s3_bucket`, `s3_region`, `s3_access_key_id`, `s3_secret_access_key`, `upload_dir = "uploads"`
- `PUT /api/admin/products/{id}/photo` (multipart field `photo`), `DELETE` on the same path
- `GET /api/images/{key}-{size}.webp`, public, `Cache-Control: public, max-age=31536000, immutable`
- `image_key` is a random 32-character hex string, new for every upload, so caches never show an old photo

- [ ] **Step 1: Write the failing tests**

```python
def test_photo_is_resized(...): ...              # 3000×2000 JPEG → 400 and 1200 wide, WebP
def test_small_photo_is_not_enlarged(...): ...
def test_sideways_photo_is_turned(...): ...      # EXIF orientation 6: width and height swap
def test_location_is_removed(...): ...           # GPS in, no EXIF out
def test_heic_png_webp_work(...): ...
def test_transparent_png_gets_white_background(...): ...
def test_bad_files_are_refused(...): ...         # text named .jpg, cut-off JPEG, SVG, GIF: 422 bad_image
def test_too_large(...): ...                     # over 15 MB: 413 too_large; over 60 megapixels: 422 bad_image
def test_failed_save_keeps_old_photo(...): ...   # storage raises: 502, image_key unchanged
def test_strange_image_names_are_404(client): ...  # "../x-small.webp", "abc-huge.webp"
```

- [ ] **Step 2:** Run them. Expected: FAIL. Implement with `ImageOps.exif_transpose` and `Image.MAX_IMAGE_PIXELS`. Decide the type from the file's content, not its name. Store both sizes before changing `image_key`. Expected: PASS.
- [ ] **Step 3:** Build the photo field with preview, progress, "Replace" and "Remove". `ProductPhoto` shows the picture when `image_key` exists and the name otherwise; cards use `small`, the product page `large`. Alt text is the product name.
- [ ] **Step 4:** Upload a 12 MB photo through the web app on a production build, because the rewrite may have its own size limit. Expected: 200 and the photo appears in the shop. If it is cut off, raise the limit in `next.config.ts`.
- [ ] **Step 5:** Run all API and web checks. Expected: PASS. Commit: `feat: add product photos`.

### Task 7: Delivery days and shop settings

**Files:** Create `api/app/admin/delivery.py`, `api/tests/test_admin_delivery.py`, delivery page, `web/components/admin/{delivery-day-row,add-day-form,shop-settings-form}.tsx`. Modify `api/app/delivery.py`, `api/app/seed.py`, message files.

**Interfaces — produces:**
- `GET /api/admin/delivery-days` → days from today on, each with its number of orders that are not cancelled
- `POST /api/admin/delivery-days {date, deadline?}`; without a deadline it is 18:00 the evening before. 409 `date_exists`
- `POST /api/admin/delivery-days/next` → adds the next 8 Tuesdays and Fridays that do not exist yet
- `PATCH /api/admin/delivery-days/{id} {is_open?, deadline?}`
- `GET` and `PUT /api/admin/settings {min_order_cents, delivery_fee_cents}`, both from 0 to 50000
- `deadline` is sent as Berlin wall time, `2027-03-28T18:00`, and converted on the server
- `delivery.add_upcoming_days(session, start: date, count: int = 8) -> int`, moved from `seed.py` and counting only new days

- [ ] **Step 1: Write the failing tests**

```python
def test_default_deadline_across_clock_change(admin): ...  # day 29 Mar 2027 → deadline 28 Mar 16:00 UTC
def test_date_twice(admin): ...                            # 409 date_exists
def test_past_date_and_late_deadline(admin): ...           # past date: 422; deadline after the end of the delivery day: 422
def test_add_next_days(admin, shop): ...                   # 8 new days, no duplicates, closed days stay closed
def test_closed_day_leaves_shop_but_keeps_orders(admin, client, order): ...
def test_new_fee_applies_to_new_orders_only(admin, client, order): ...
```

- [ ] **Step 2:** Run them. Expected: FAIL. Implement. Expected: PASS.
- [ ] **Step 3:** Build the screen: days with switch "Open for orders", order count and deadline; "Add next 8 days"; "Add a date"; minimum order and delivery fee. Closing a day that has orders says how many there are and that they stay.
- [ ] **Step 4:** Run all API and web checks. Expected: PASS. Commit: `feat: manage delivery days and settings`.

### Task 8: Full check and release

**Files:** Create `web/e2e/admin.spec.ts`. Modify `web/playwright.config.ts` (test password hash, `COOKIE_SECURE=false`, temporary `UPLOAD_DIR`), `README.md`, `docs/deploy.md`, `project.md`, `CLAUDE.md`.

- [ ] **Step 1:** Write the browser tests, 360 px, in English, with an accessibility check on every admin screen in both languages:
  1. A visitor without login is sent to the login page and returns to the requested page after logging in.
  2. A customer orders in the shop; the founder confirms, enters a weight, marks it packed, delivered and paid; the customer's page shows the final total.
  3. The founder changes a price and uploads a photo; both appear in the shop.
  4. The founder adds a WhatsApp chat order, is logged out in between, logs in and finishes it.
  5. A basket holding a now hidden cut can be repaired.
  6. The founder closes the next delivery day; the shop offers the following one.
- [ ] **Step 2:** Run `pnpm e2e`. Expected: PASS, including the 16 plan 1 tests.
- [ ] **Step 3:** Final review of the whole branch by a fresh reviewer, then fix what matters.
- [ ] **Step 4:** Update the documents: admin guide in `README.md`, new variables and bucket in `docs/deploy.md`, plan table in `CLAUDE.md`. State that Railway does not back up photos, so originals stay on the founder's phone or computer.
- [ ] **Step 5:** Open the pull request.
- [ ] **Step 6: Stop and ask before going live.** With approval: create a bucket in `ams` (the region cannot be changed later), set the `PHOTO_BUCKET*` variables (see `docs/deploy.md`), deploy `api`, then `web`. The founder creates the password with `cd api && uv run python -m app.security` and enters the hash in Railway as `ADMIN_PASSWORD_HASH` themselves, so the password never appears in this chat or in git.
- [ ] **Step 7:** On the live site: log in, upload one photo, then cancel the test orders KF-1001 and KF-1002. Check that `/api/admin/orders` without login gives 401.
