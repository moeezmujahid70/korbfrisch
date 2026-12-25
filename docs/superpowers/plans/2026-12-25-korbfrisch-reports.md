# Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The founder sees sales, open payments, best sellers and repeat customers for any period, and downloads the orders for bookkeeping.

**Architecture:** One read-only API module with two endpoints that share the same filters: a report and a CSV file. The page is a server component. All filters live in the page address, as fixed words and dates.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies, no migration.

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`, section 4, Reports

## Global Constraints

- Everything in `CLAUDE.md` under Rules. Whole cents, `Europe/Berlin`, both languages, 360 px.
- Sales leave out cancelled orders and use the final price once entered, the estimate before that. The screen shows which is which.
- Unpaid counts the same orders as Today: confirmed, packed and delivered.

## Decisions the spec leaves open

- **Dates** count by delivery day. A filter switches to the date of the order.
- **Periods:** today, this week (Monday to Sunday, default), this month, or two dates. One delivery day is a range with the same date twice.
- **New orders** are part of sales, as in the spec, but shown separately because they are not confirmed.
- **CSV:** one line per order and no names, phones or addresses. The order number leads to them in the admin panel. Cancelled orders are left out unless they are chosen in the filter, so the sum of the file is the sales total on the screen.
- **CSV format:** German uses semicolons and decimal commas, English commas and points, so a spreadsheet in that language opens it directly.
- **Repeat customers:** customers of the period with more than one order that was not cancelled, at any time.

## Review Focus

1. An order placed at 00:30 in Berlin belongs to that day, not to the day before (UTC).
2. An order with weights uses the final price in sales, best sellers and CSV.
3. A period without orders shows zeros and no average.
4. The sum of the CSV equals the sales total, with every filter.
5. An address with nonsense or swapped dates still opens the page.

## Tasks

### Task 1: API

**Files:** new `api/app/admin/reports.py`, `api/tests/test_reports.py`

**Produces:** `GET /api/admin/reports` and `GET /api/admin/reports/orders.csv`, both with `period=today|week|month|custom`, `from`, `to`, `by=delivery|ordered`, `status`, `source`, `paid`; the CSV also with `locale`. Custom needs both dates in order, otherwise 422 `{"code": "bad_date"}`.

- [x] Tests first, then code

### Task 2: Page

**Files:** `web/lib/admin/report-filter.ts`, `web/app/[locale]/admin/(panel)/reports/page.tsx`, `web/components/admin/report-filters.tsx`, link on Today, browser test

- [x] Tests first, then code

### Task 3: Finish

- [x] Accessibility test in both languages, all checks, review by the author, `README.md`, `CLAUDE.md`, pull request. No deployment.
