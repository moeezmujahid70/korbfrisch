# Coupons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The founder creates a coupon, shares it as a link, and sees how often it was used. Customers see the discount before they order.

**Spec:** `docs/superpowers/specs/2026-12-25-korbfrisch-coupons-and-shop-controls-design.md`, sections 7 to 11.

**Architecture:** One table `coupons`. Orders copy code, type and value and keep an estimated and a final discount. `app/coupons.py` holds the calculation and all reasons for a refusal. The browser mirrors the calculation for display, and the check of the expected total catches any difference.

## Decisions the spec leaves open

- A coupon refusal is `{"code": "coupon", "reason": …, "total_cents": total without the coupon}`
- Reasons: `unknown`, `not_started`, `ended`, `used_up`, `used_phone`, `minimum`. `POST /api/coupons/check` cannot know about the phone number, so `used_phone` only appears when ordering
- Typed codes are saved in capitals without spaces and hyphens. Generated ones are shown as `K7F9-QX2M`
- A free delivery coupon on an order that is delivered free anyway is left out of the order, so it is not used up
- While the shop is a demo, demo orders count as uses. Once it is open, only real orders do
- The link shows the offer and a button into the shop. The code is checked in the browser, so link previews never touch it
- Locks are always taken in the order delivery day, then coupon

## Tasks

- [x] API: table, calculation, limits, final weights, reports, CSV, admin endpoints
- [x] Shop: link, basket, checkout, review, confirmation
- [x] Admin panel: list, form, sharing, "Add order", order page, reports
- [x] Privacy draft, launch checklist, documents, dark look, 360 and 1280 px
