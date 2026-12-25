# Korbfrisch

Phone-first shop for halal meat and groceries in Nuremberg, Fürth and Erlangen. Customers order on the website or via WhatsApp, and every website order is saved first. Demo stage: no real orders until the legal checklist in `project.md` is clear.

## Read first

- `project.md`: business idea, decisions, open questions, legal checklist
- `docs/superpowers/specs/`: approved designs. The spec wins if a plan disagrees with it.
- `docs/superpowers/plans/`: build plans, one file per stage
- `docs/design/mobile-iteration-1.html`: visual reference. Section 10 of the version 1 spec lists where to deviate.

## Plans

The work is split into several plans. Write each one when the previous is finished, against the code that exists then. Keep this table current.

| Plan | Contains | Status |
|---|---|---|
| 1. Shop and orders | Shop, basket, checkout, saved orders, demo | Done, demo is live (`docs/deploy.md`) |
| 2. Admin | Login, orders, "Add order", products, prices, images, delivery days | Done, live. Login works once the password hash is set (`docs/deploy.md`) |
| 3. Alerts and butcher list | Telegram, email, butcher list, three fixes in the admin panel | Done, live. Alerts start once Telegram is set up (`docs/deploy.md`) |
| 4. Shop experience | Matching products, order again, information pages, footer, link preview | Done, live |
| 5. Reports | Sales, open payments, CSV | Done, live |
| 6. Launch preparation | Legal pages, product details, checklist, opening the shop | Done, live. The shop stays a demo until it is opened in the admin panel |
| 7. Desktop view | Shop and admin panel use the width of a laptop | Done, live |
| 8. Customer login | Optional login with a code by email, saved details, past orders | Done, live. Appears once the email service is set up (`docs/deploy.md`) |
| 9. Contact | Contact form, inbox, WhatsApp and Telegram buttons, placeholders in the demo | Done, live |
| 10. Dark mode | Dark look for shop and admin panel, follows the device or a choice | Done, live |
| 11. Customers and shop controls | Customer list, shop settings, free delivery from an amount, daily limit, shop notice | Done, live |
| 12. Coupons | Coupons with dates and limits, shared as a link | Done, live |
| 13. Account improvements | Earlier guest orders, current and past orders, several addresses | Built, not deployed yet |
| 14. Launch | Domain, legal answers, real data, opening | Needs the butcher and the legal checklist |

## Stack

- `web/`: Next.js, TypeScript, Tailwind, shadcn/ui, next-intl. Use pnpm.
- `api/`: FastAPI, SQLAlchemy, Alembic, Postgres. Use uv.
- Hosting: Railway, EU West (Amsterdam)

Setup and commands are in `README.md`.

## Rules

- Money is whole euro cents. The API calculates every price and total and never trusts prices from the browser.
- Deadlines use `Europe/Berlin`.
- All visible text exists in German and English, in the message files.
- Show price per kg beside every price.
- Design for 390 px, keep it working at 360 px. From 1024 px (`lg`) the same components switch to columns. Centre content with `shell`. Tap targets at least 48 px, text at least 16 px.
- WhatsApp messages and Telegram alerts never list items or contain names, phones or addresses. Meta's rules do not permit raw meat sales.
- Colours are tokens in `web/app/globals.css`, each with a light and a dark value. `lib/colours.test.ts` checks the contrast.
- Never log customer names, phones or addresses.
- Never invent reviews, certificates, prices or butcher details. Hide what is unknown.
- Secrets only in environment variables, never in git.

## Workflow

- Write the failing test first, then the code.
- Work on a branch per plan and open a pull request into `main`.
- Ask before deploying, or before anything that costs money or goes public.
- When a business decision changes, update `project.md` in the same change.
