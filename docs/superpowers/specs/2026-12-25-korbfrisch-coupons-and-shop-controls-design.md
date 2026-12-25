# Korbfrisch coupons, customers and shop controls: design

**Date:** 25 December 2026
**Status:** approved 25 December 2026

Labels: **Agreed** = agreed in conversation. **My call** = chosen by Claude, change it if you disagree.

## 1. Goal

The founder runs offers and the main shop rules from the admin panel, without a developer: create a coupon, send it as a link in WhatsApp, see which coupons are active and how often they were used, see who has registered, and change the minimum order.

**Success:** a coupon can be created and shared from a phone in about a minute, the customer sees the discount before ordering, and the total is right everywhere, also after the meat is weighed.

**Would make it a failure:** a customer pays more than the total they saw, a coupon is used more often than allowed, or an offer costs more than the founder expected.

**Not included:** automatic sending of offers, consent to receive offers, several coupons on one order, coupons for single products, creating many personal codes at once, referral or loyalty points, export of customers.

## 2. What exists already

- Minimum order and delivery fee can be changed under Admin → Delivery. The API checks both.
- Customers who log in are saved, but the admin panel does not show them.
- There are no coupons.

## 3. Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| Shared codes only | Simplest, but a code can spread and one person cannot be rewarded | Not chosen |
| Personal codes only | Most control, but each customer needs a separate message | Not chosen |
| One coupon type with limits | Slightly more to build. A total of 50 suits a group, a total of 1 makes a personal code | **Agreed** |

## 4. Build order

Two plans, each with its own pull request:

1. **Customers and shop controls** (sections 5 and 6)
2. **Coupons** (sections 7 to 11)

## 5. Shop settings page (My call, except the minimum order)

The two existing settings move from Delivery to a new page, "Shop settings", because they are easy to miss there. The form on the Delivery page is replaced by a link.

| Control | What it does | Empty means |
|---|---|---|
| Minimum order | As today | Not allowed, use 0 |
| Delivery fee | As today | Not allowed, use 0 |
| Free delivery from | Goods of this value or more are delivered free | Off |
| Most orders per delivery day | A day with this many orders is no longer offered in the shop | No limit |
| Shop notice | Short text at the top of the shop, German and English, with an optional last day. Example: "No delivery on 1 January" | No notice |

**Rules**
- "Free delivery from" is compared with the goods before any coupon. The basket shows how much is missing.
- Cancelled orders do not count towards the limit of a delivery day. The API locks the delivery day while it saves an order, so two customers cannot both take the last place.
- A full day is marked "Full" in the admin panel. The founder can still add orders to it with "Add order".
- A notice needs both languages. It disappears after its last day, Nuremberg time.

Stopping all orders needs no new control: closing the delivery days does that already.

## 6. Registered customers

**List:** name, email, phone, registered on, number of orders, total spent. Newest first, 50 per page, with a search by name, email or phone.

**Customer page:** saved details, their orders with a link to each, WhatsApp button if a phone number is saved, and "Delete account".

**Rules (My call)**
- Only people who logged in at least once are listed. Guests are not, and the page says so. Until the email service is set up nobody can log in, so the list stays empty.
- Order numbers and totals leave out cancelled orders, and use the same rule for demo orders as the reports.
- The founder cannot edit the details. "Delete account" does the same as when customers delete it themselves: orders stay, without a link to the account.
- The search is sent in the request body, not in the address, so names and phone numbers do not end up in server logs.

## 7. Coupons in the admin panel (Agreed, details are my call)

```text
Coupons                        [+ New coupon]
WELCOME10   10% off · from €35
Active until 31 Jan · 12 of 50 used
[Share on WhatsApp]  [Copy link]  [Pause]

K7F9-QX2M   Free delivery
Active until 15 Jan · 0 of 1 used
```

| Field | Rule |
|---|---|
| Code | Typed (4 to 20 letters and digits) or generated (8 characters without lookalikes such as 0 and O). Unique. Capitals, spaces and hyphens do not matter when it is entered |
| Type | Percentage off (1 to 100), fixed amount off, or free delivery |
| Minimum order | Optional. The shop's own minimum always applies too |
| First and last day | Required. Valid from the start of the first day to the end of the last, Nuremberg time |
| Uses in total | Optional. 1 makes it a personal code |
| Uses per phone number | 1 by default, can be left empty |
| Internal note | Optional, for example "Dorm group". Never shown to customers |

- The form shows an example: "On a €35 order: €3.50 off".
- The list has three groups: active, planned, and ended. Ended includes paused and used up, with the reason shown.
- Each coupon shows its uses, the total discount given and the sales it brought in, without cancelled orders.
- Code, type and value are fixed once created, because the link may already be shared. Everything else can be changed.
- Coupons are paused, never deleted.

## 8. Sharing

- The link is `/{language}/c/{code}`. "Share on WhatsApp" opens WhatsApp, where the founder picks the chat. The founder chooses a German or English message.
- The message contains only the offer, minimum, last day and link. It never names products:

```text
10% off your next Korbfrisch order.
From €35, until 31 January.
https://…/en/c/WELCOME10
```

- Opening the link does not use up the coupon, so WhatsApp's link preview does no harm. The preview is the general one of the shop, and search engines do not list these pages.
- **The founder only sends offers to people who agreed to receive them.** The share screen reminds them.

## 9. What the customer sees

- The link opens the shop with a short message about the offer. The coupon stays on the phone until it is used, removed or no longer valid.
- Basket and checkout show a line "Coupon WELCOME10 −€3.50" with a button to remove it. At checkout a code can also be typed in.
- Below the coupon's minimum, the basket says how much is missing and charges the normal price.
- If a coupon does not work, the reason is shown: unknown, not started, ended, used up, already used with this phone number, or minimum not reached. A paused coupon is reported as unknown.
- If the coupon stops working while someone is ordering, the order is not saved. They see the reason and the new total, and decide again.
- The confirmation page and the order in the account show the discount.

## 10. Calculation

The API calculates everything. The browser only shows a preview, and the existing check of the expected total catches any difference.

1. Goods = sum of all lines.
2. Delivery fee = the shop's fee, or 0 from the "free delivery from" amount.
3. Both minimums are compared with the goods before the discount.
4. Discount:
   - Percentage: of the goods only, rounded half up to a whole cent
   - Fixed amount: at most the value of the goods
   - Free delivery: the delivery fee. If delivery is already free, the coupon is not used up and the customer is told
5. Total = goods + delivery fee − discount.

Example: €35.00 goods + €2.00 delivery − 10% (€3.50) = €33.50.

**After weighing:** percentage and fixed discounts are recalculated from the final goods. The minimums and "free delivery from" are not checked again, so a light pack never costs the customer the discount.

**Counting uses**
- Uses are counted from the saved orders, without cancelled ones. The API locks the coupon while saving, so the last use cannot be taken twice.
- An order that is cancelled and then reopened keeps its discount, even if the coupon has been used up since.
- Demo orders do not count once the shop is open.

**Add order:** the founder can enter a coupon code there too, because offers are answered in chat. Dates, limits, pause and minimums are not enforced for these orders, but the screen shows a warning.

## 11. Technical notes

- New table for coupons. Orders get a link to the coupon, copies of its code, type and value, the estimated discount and the final discount. Existing orders have no coupon and a discount of 0.
- Final weights, reports and the CSV must use the discount. The CSV gets the columns "Coupon" and "Discount", and "Goods" stays the value before the discount. The reports show the discounts given in the period.
- Checking a code is limited per IP address. Only wrong codes count, because a whole dorm can share one address.
- Emails and Telegram alerts keep their content. Their total already includes the discount.
- The privacy draft gets two additions: the coupon saved on the phone, and the coupon saved with the order.
- `project.md` gets the decisions, the new controls, and a legal point: ask what an offer must state, and what consent is needed before sending offers by WhatsApp. The same point goes into the launch checklist.

**Tests:** each discount type, rounding, final weights, both minimums, first and last minute of a coupon, limits with two orders at once, cancelled orders, a full delivery day, reports and CSV adding up, admin access, no customer details in addresses or logs, and one full order from a coupon link on a 360 px screen.
