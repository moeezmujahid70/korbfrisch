# Shop Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Customers find matching products, reorder in one tap, and can read how delivery, payment, halal and contact work.

**Architecture:** Matching products are a list of ids on the product, chosen in the admin panel. Contact and halal details are columns of the single `settings` row, edited on a new admin page and sent with the catalogue. The information pages are server components that use live settings and stay hidden while their facts are unknown. The last order is remembered on the phone only.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`, plus the founder's approval on 25 December 2026 of: matching products, order again, delivery and payment page, FAQ, halal and origin page, contact and footer, link preview.

## Global Constraints

- Everything in `CLAUDE.md` under Rules. Above all: never invent certificates or butcher details, hide what is unknown, both languages, 360 px, 48 px tap targets.
- Order again uses today's prices and stores only option ids and quantities, no personal data.
- Not in this plan: legal pages (plan 6, launch), recipes, meal boxes, reviews, vouchers, accounts.
- Not decided, so not mentioned on any page: delivery time of day, cancellation after confirmation, fresh or frozen.

## Review Focus

1. A matching product is hidden, sold out or already in the basket: it is not suggested.
2. The last order contains something that is sold out or gone: the rest can still be ordered.
3. The halal certificate expires: the page and its links disappear, and Today says so.
4. No contact details and no halal text: no empty page and no dead link.
5. An old product form is saved after this release: it cannot erase the matches.

## Tasks

### Task 1: API

**Files:** `api/app/models.py`, a migration, `api/app/catalogue.py`, `api/app/admin/products.py`, new `api/app/admin/info.py`, `api/app/admin/orders.py`, `api/app/seed.py`; tests `test_admin_products.py`, `test_admin_info.py`, `test_catalogue.py`

**Produces:**
- `products.goes_with: int[]`, default empty. In the catalogue and the admin product. At most 4, existing, no duplicates, not the product itself (422 `{"code": "invalid"}`). Required when editing, optional when creating.
- `settings`: `contact_phone`, `contact_email`, `halal_de`, `halal_en`, `halal_valid_until`, `halal_certificate_key`
- Catalogue `info: {phone, email, halal: {text_de, text_en, valid_until, certificate_key} | null}`. `halal` needs both texts and is null from the day after `valid_until`, Berlin time.
- `GET/PUT /api/admin/info`, `PUT/DELETE /api/admin/info/certificate`
- `Today.halal_expired: bool`

- [x] Tests first, then code, then `uv run pytest -q` and `ruff`

### Task 2: Matching products and order again

**Files:** `web/lib/suggest.ts`, `web/lib/basket-context.tsx`, `web/components/{suggestions,order-again}.tsx`, product page, basket, home, admin product form

**Produces:** `matchesFor(product, catalogue)` (at most 3) and `suggestionsFor(basket, catalogue)` (at most 2, without what is in the basket); both leave out hidden and sold-out products, `useBasket().last` and `complete()`, which remembers the basket and empties it.

- [x] Tests first, then code

### Task 3: Information pages, footer and link preview

**Files:** `web/app/[locale]/(shop)/{delivery,faq,halal,contact}/page.tsx`, `web/components/footer.tsx`, `web/app/[locale]/layout.tsx`, `web/public/preview-{de,en}.png`, admin page `info`

- [x] Browser tests first, then code

### Task 4: Finish

- [x] Every new page in the accessibility test, in both languages
- [x] All checks, review by the author, one fix pass, `README.md`, `CLAUDE.md`, `project.md`, pull request. No deployment.
