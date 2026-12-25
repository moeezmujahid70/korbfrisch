# Launch Preparation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Everything the software needs before the first real order, so that only real-world steps are left.

**Architecture:** Legal texts are rows the founder edits in the admin panel and publishes when they are checked. One API module decides what still blocks the opening. The shop is a demo until the founder opens it on the checklist page, which replaces the `DEMO_MODE` variable.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`, sections 3, 6 and 7, and the checklist in `project.md`, section 11

## Global Constraints

- Everything in `CLAUDE.md` under Rules. Nothing here is legal advice. Drafts mark every open point with `[[...]]` and cannot be published while one is left.
- The live site stays a demo. No deployment in this plan.

## Legal facts used (read on 25 December 2026)

| Source | Consequence |
|---|---|
| [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html) | Name, address, email and fast contact, always reachable |
| [Art. 9 and 14 LMIV](https://eur-lex.europa.eu/legal-content/DE/TXT/HTML/?uri=CELEX:32011R1169) | Food details, except the date, before the order: also producer and, unless exempt, nutrition |
| [§ 312j BGB](https://www.gesetze-im-internet.de/bgb/__312j.html) | Button with nothing but "zahlungspflichtig bestellen" or an equally clear text |
| [§ 312 (2) no. 8](https://www.gesetze-im-internet.de/bgb/__312.html), [§ 312g](https://www.gesetze-im-internet.de/bgb/__312g.html), [§ 356a BGB](https://www.gesetze-im-internet.de/bgb/__356a.html) | Open: does a withdrawal right, and with it a "Vertrag widerrufen" function, apply to regular delivery rounds? |

## Not in this plan

- The withdrawal function. It is built if the legal check says it is needed.
- The order button. It says "Order now" next to "not binding yet". Its wording and the moment of the contract belong together and are decided by the legal check.

## Review Focus

1. Nobody can open the shop while something is missing, also not by calling the API directly.
2. Opening never happens by itself, for example through this release.
3. An open shop does not fall back to demo when a product is edited. Instead, an incomplete product cannot be shown.
4. A text with an open point, or in one language only, never reaches customers.
5. Legal links are reachable from every shop page.

## Tasks

### Task 1: API

- `products`: `producer_de/en`, `nutrition_de/en`
- `legal_pages(kind, text_de, text_en, published, updated_at)` with kinds `imprint`, `privacy`, `terms`, `returns`
- `settings.opened_at`, `settings.launch_checks text[]`; `demo_mode` in the catalogue is `opened_at is null`
- `GET /api/legal/{kind}`, catalogue `info.legal: kind[]`
- `GET/PUT /api/admin/legal/{kind}` with drafts
- `GET /api/admin/launch`, `PUT /api/admin/launch/checks/{key}`, `POST /api/admin/launch/open` and `/close`
- Refusals: 409 `placeholders`, `not_ready`, `shop_open`, `details_missing`
- Fixes: alerts that were never tried are shown, "Try again" shows a new failure at once, "about" on the butcher list, two simultaneous "Add next 8" taps

### Task 2: Web

- Legal pages, footer and links on product, basket, review and confirmation
- Admin: checklist page, legal editor, two new product fields, link on Today

### Task 3: Finish

- Accessibility tests, all checks, review by the author, documents, pull request
