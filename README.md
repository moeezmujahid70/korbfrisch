# Korbfrisch

Halal meat and groceries, delivered fresh in Nuremberg, Fürth and Erlangen. See `project.md` for the business and `docs/` for designs and plans.

## Local setup

Needs [uv](https://docs.astral.sh/uv/), pnpm, Node and Postgres 18 (`brew install postgresql@18`).

```sh
scripts/db.sh start              # project-only database on port 5433

cd api
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run python -m app.seed        # demo products, safe to repeat
uv run uvicorn app.main:app --reload
```

In a second terminal:

```sh
cd web
pnpm install
pnpm dev                         # http://localhost:3000
```

## Admin panel

Open `/de/admin` or `/en/admin`. There is one password. To set it:

```sh
cd api && uv run python -m app.security      # asks for a password and prints its hash
```

Put the hash into `api/.env` as `ADMIN_PASSWORD_HASH='…'`, in single quotes because it contains `$`, and set `COOKIE_SECURE=false` for local use. A new password logs out every device.

| Screen | What it is for |
|---|---|
| Today | New orders, overdue orders, today's deliveries, unpaid orders, alerts that could not be sent |
| Orders | Find, confirm, weigh, deliver, mark as paid or cancel. "Add order" is for orders from a WhatsApp chat. |
| Products | Prices, cuts, texts, photos. Switches for "available" and "shown in shop". |
| Butcher list | Meat for one delivery day, added up by cut, to copy or print. Open it from Today or Delivery. |
| Reports | Sales, open payments, best sellers and repeat customers for a period, and a CSV file without personal data. Open it from Today. |
| Launch checklist | What is still missing before real orders, the legal pages, and the button that opens or closes the shop. Open it from Today. |
| Coupons | Create, share, change and pause coupons, and see how often they were used. Open it from Today. |
| Messages | What customers sent with the contact form. Delete them once they are settled. Open it from Today. |
| Contact & halal | Phone, email, Telegram name, halal text and certificate. The shop only shows what is filled in, and hides the halal page once the certificate has expired. Open it from Delivery. |
| Delivery | Delivery days and deadlines. Marks days that are full |
| Shop settings | Minimum order, delivery fee, free delivery from an amount, most orders per delivery day, and a notice at the top of the shop. Open it from Today or Delivery. |
| Customers | Everyone who has logged in, with their details and orders. Guests are not listed. Accounts can be deleted, orders stay. Open it from Today. |

Photos can be JPEG, PNG, WebP or HEIC, up to 15 MB. The shop keeps only small copies without location data, **so keep the originals on your phone or computer**. Locally the copies are in `api/uploads`.

## Checks

```sh
cd api && uv run pytest && uv run ruff check .
cd web && pnpm test && pnpm lint && pnpm typecheck
cd web && pnpm exec playwright install chromium   # once
cd web && pnpm e2e                                # full orders on a 360 px phone
```

API tests use the `korbfrisch_test` database, browser tests use `korbfrisch_e2e_test`. Neither touches your local shop data.

See `docs/deploy.md` for hosting.
