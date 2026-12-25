# Korbfrisch version 1: design

**Date:** 24 December 2026
**Status:** approved 24 December 2026. Section 10 was added afterwards, from the founder's mobile design.

Labels: **Agreed** = agreed in conversation. **My call** = chosen by Claude, change it if you disagree.

## 1. Goal

People in Nuremberg order halal meat and groceries from their phone. Every order lands in one admin list, so the founder can confirm it, send the butcher one combined list and deliver twice a week.

**Success:** no order is lost, the butcher list needs no manual adding up, and the founder can run a delivery day from a phone.

**Not in version 1:** customer accounts, online payment, stock counts, live tracking, native app, a bot that reads WhatsApp messages, automatic WhatsApp alerts.

**Added on 25 December 2026:** a desktop view and an optional customer login. See the plans of that date.

**Would make it a failure:** ordering stops because WhatsApp blocks the number, or a customer pays a price they did not expect.

## 2. Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| Next.js + FastAPI + Postgres on Railway | One provider and suits the founder's Python experience, but two apps to maintain | **Agreed** |
| Next.js + Supabase | Less code and ready-made login, but needs separate app hosting | Not chosen |
| Static site + WhatsApp only | Fastest, but orders are not saved | Not chosen |

## 3. How customers order (Agreed)

| Route | Saved | Founder is notified by |
|---|---|---|
| "Order now" on the website | Automatically | Telegram + email |
| "Order via WhatsApp" on the website | Automatically, before WhatsApp opens | Telegram + email, plus the chat if the customer presses send |
| Direct WhatsApp message | Founder enters it with "Add order" | The chat itself |

**Checkout fields:** name, phone, address (street or dorm, room), delivery day, payment (cash or bank transfer), optional email, optional note.

**WhatsApp message**, with no item list:

```text
Hello Korbfrisch! I placed order KF-1042.
Delivery: Friday
Estimated total: €36.76
```

**Order rules**
- The server calculates all prices and totals. Prices sent by the browser are ignored.
- The server checks the minimum order, product availability and order deadline, using Nuremberg time.
- Pressing the button twice creates one order.
- Prices, product names and cuts are copied into the order, so later changes do not affect it.
- After saving, the customer sees a confirmation page with the order number and a WhatsApp button. Its link contains a random code, so orders cannot be found by guessing numbers.
- If the WhatsApp app does not open, the order is still saved and the page says so.
- The page says the order is a request until Korbfrisch confirms it. The button wording and the moment the contract is made need a legal check.

**Confirming (My call):** "Confirm" in the admin panel changes the status and opens WhatsApp with a short ready-made message to the customer. If an email was given, a confirmation email is sent too.

## 4. Admin panel

At `/admin` in the same Next.js app, designed for a phone. One login.

| Screen | What it does |
|---|---|
| Today | New orders to confirm, today's deliveries, unpaid orders, the next deadline |
| Orders | List, filters, order details, status, paid yes/no, final weight and price, "Add order" |
| Butcher list | Confirmed meat for one delivery day, added up by product and cut, to print or copy |
| Products | Add, edit, hide, price, availability, cuts, one photo |
| Delivery days | Date, order deadline, open or closed |
| Reports | See below |

**Statuses:** New, Confirmed, Packed, Delivered, Cancelled.
**Paid is a separate yes/no (My call)**, because a bank transfer can arrive before delivery.

**Order source:** Website, Website + WhatsApp, WhatsApp chat. "Add order" uses WhatsApp chat by default.

**Products** are hidden, never deleted, once they have been ordered. Price per kg is calculated from price and pack size.

### Reports (Agreed: today's orders, confirmed orders, orders by source)

Filter by today, this week, delivery day or a chosen date range, and by status, source and paid or unpaid.

- Number of orders by status and by source
- Sales total and average order, without cancelled orders
- Unpaid total
- Best-selling products
- Repeat customers, matched by phone number
- CSV export

Sales use the final price once entered and the estimate before that. The screen shows which is which. Margin and hours are left out because they need purchase prices and time records (My call).

## 5. Notifications (Agreed)

- Each website order sends a Telegram message to the founder's private group, plus an email.
- Content: order number, delivery day, total, source and a link to the order in the admin panel. No customer name, phone or address.
- The order is saved first. If an alert fails, the order is unaffected, the alert is retried, and the Today screen shows the failure.

## 6. Technical design

```text
Browser → Next.js (shop + /admin) → FastAPI → Postgres
                                       ├→ storage bucket (images)
                                       ├→ Telegram
                                       └→ email service
```

- **Frontend:** Next.js, TypeScript, Tailwind, shadcn/ui, next-intl (German and English)
- **Backend:** FastAPI, SQLAlchemy, Alembic, Pillow for images
- **Hosting:** Railway, EU region (Amsterdam). Hobby for the demo, Pro at launch for automatic database backups.
- **Bucket region:** check that an EU region is offered before creating it, because it cannot be changed later.

**Data**
- Product: name, description (DE/EN), category, origin, ingredients, allergens, image, available, hidden
- Product option (the cut): product, name and explanation (DE/EN), pack size, pieces, serves, price, available. Every product has at least one, because cuts can have different prices
- Delivery day: date, deadline, area, open or closed
- Order: number, public code, source, status, paid, name, phone, address, email, note, delivery day, payment method, delivery fee, estimated total, final total, timestamps
- Order item: order, product, copied name, cut and price, quantity, final weight, final price
- Notification: order, channel, sent or failed, attempts

Money is stored in whole cents.

**Images:** JPEG, PNG and WebP uploads, checked for type and size, saved as small and large WebP. The bucket is private, so images are served through the backend with long caching. iPhone HEIC photos must work or show a clear message. Railway does not back up buckets, so originals are kept elsewhere.

**Security and privacy**
- Hashed password, secure session cookie, limited login attempts
- Admin access checked in FastAPI, not only on the page
- Rate limit and a hidden spam field on the order form
- Secrets only in Railway variables
- Privacy policy names Railway, WhatsApp, Telegram and the email service
- How long customer data is kept: open, ask the tax adviser about required record periods

**Tests:** totals, minimum order, deadlines around the cut-off and clock changes, double submission, copied prices, butcher list totals, report totals, admin access, failed alerts, and one full order on a 360 px screen.

## 7. Build order

1. Shop with sample products, basket, German and English
2. Database, saved orders, both order buttons
3. Admin login, orders, products, images, delivery days
4. Alerts, butcher list, "Add order", reports
5. Legal pages, testing on real phones, launch

Steps 1 and 2 are enough to show people a demo. No meat sales before the legal checklist is clear.

## 8. Known risk

Meta's Commerce Policy lists raw meat as not permitted, and WhatsApp's business policy applies it to commerce on WhatsApp. The short message lowers the risk but does not remove it. Orders written directly in chat carry the most risk, so a quick reply should point people to the website.

## 9. Still open, does not block the build

- Real products and prices, dorms and butcher
- Minimum order, delivery fee and deadlines (editable settings, starting at €30, €2 and 6 pm the evening before)
- Rule for packed weight. Proposed: never more than 10% above the estimate without asking
- Email service
- Text of the legal pages

## 10. Mobile design

Reference: [mobile design, iteration 1](../../design/mobile-iteration-1.html). Follow it for layout, colours and type. It replaces the deep green idea: the brand colours are aubergine and saffron on warm cream.

Changes needed so the design matches this spec:

| In the design | Build instead |
|---|---|
| Review screen has only "Send order on WhatsApp" | "Order now" (aubergine, first) and "Order via WhatsApp" (green, second) |
| WhatsApp message lists every item, name and address | The short message from section 3 |
| No phone or email field | Phone (required) and email (optional), because "Order now" needs a way to reach the customer |
| "Order on WhatsApp" text on Home | "Order online or on WhatsApp" |
| Meal boxes category | Hidden until it contains products |
| Placeholders such as [Butcher name] | The row is hidden until real information exists |
| Some text at 14 or 15 px, language buttons 46 px high | At least 16 px and 48 px |

Screens the design does not show, to build in the same style: empty basket, below minimum order, form errors, item sold out or price changed at checkout, no open delivery day, order confirmation, German versions, and the admin panel.
