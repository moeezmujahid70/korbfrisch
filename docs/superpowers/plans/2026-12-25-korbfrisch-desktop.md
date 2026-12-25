# Desktop View Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The shop and the admin panel use the space of a laptop or desktop screen. Phones look exactly as before.

**Approved:** 25 December 2026, as a sketch in the chat: categories left, products as a grid, basket right.

**Architecture:** Phone first stays. One `shell` utility centres content and lets bars reach the edges. From 1024 px (`lg`) the same components switch to columns, so there is no second set of pages.

**Tech Stack:** as in `CLAUDE.md`, no new dependencies

**Spec:** `docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md`. This plan adds the desktop view to it.

## Layout from 1024 px

| Page | Layout |
|---|---|
| All shop pages | One header with Shop, Delivery & payment, Questions, language and basket |
| Home | Headline and button beside the steps, four products in a row |
| Shop | Categories, product grid, basket that stays in view |
| Product | Photo left, details and "Add to basket" right |
| Basket | Form left. Right: total and button first, so they are always in view, then the items |
| Review | Order left, next steps and buttons right |
| Information and legal pages | One readable column |
| Admin | Navigation on the left, with reports, contact and checklist. Lists as a grid, forms in one column |
| Sheets | Centred window instead of bottom sheet |

## Review Focus

1. Phones at 360 and 390 px do not change.
2. Widths in between (768, 1024) neither scroll sideways nor squeeze text.
3. Nothing important exists only on one size, and no control appears twice.
4. The butcher list still prints on one page.

## Tasks

- [x] Tests, `shell`, shop pages
- [x] Admin pages
- [x] Accessibility at four widths, screenshots, all checks, pull request
