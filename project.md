# Korbfrisch

> Halal meat & groceries, delivered fresh.
> Halal-Fleisch & Lebensmittel, frisch geliefert.

**Status:** idea and design stage, no sales yet
**Location:** Nuremberg, Germany
**Last updated:** 24 December 2026

Labels used in this file:
- **Decided:** agreed by the founder
- **Proposed:** suggested, still to be confirmed
- **Assumption:** a guess that needs real data

---

## 1. Product idea

Korbfrisch is a mobile-first website where people in Nuremberg, Fürth and Erlangen order halal meat and groceries. Customers build a basket and order directly on the website or through WhatsApp. Every website order is saved first. Orders are collected during the week and delivered by car on two fixed days.

**Problem:** students and families who want halal meat, desi cuts and desi groceries often need separate trips to several shops.

**Solution:** one simple order, clear prices and delivery to the door or dorm.

**How it makes money:** buy at reseller or bulk prices, sell to households at a margin, and keep delivery cheap by serving many orders per stop.

The name means "basket-fresh" and is modelled on the German word "ofenfrisch".

## 2. Decisions so far

| Topic | Decision | Status |
|---|---|---|
| Name | Korbfrisch | Decided |
| Main focus | Meat and groceries, with masalas as an extra | Decided |
| Ordering | Order on the website or via WhatsApp; website orders are always saved first | Decided |
| Direct WhatsApp orders | Accepted, and entered by hand in the admin panel | Decided |
| Order alerts | Telegram bot and email, for the team only | Decided |
| Customer login | Optional, with a code by email instead of a password. Appears once the email service is set up | Decided |
| Admin panel | Orders, products, prices, photos, delivery days, butcher list, reports, customers, shop settings | Decided |
| Shop rules | Minimum order, delivery fee, free delivery from an amount, most orders per delivery day and a shop notice are set in the admin panel | Decided |
| Coupons | Percentage, fixed amount or free delivery, with dates and limits, shared as a link. | Decided |
| Technology | Next.js, FastAPI and PostgreSQL on Railway | Decided |
| Payment in version 1 | Cash or bank transfer, no online payment | Decided |
| Delivery | Two fixed days per week, by own car | Decided |
| Delivery area | Nuremberg, Fürth and Erlangen | Decided |
| Delivery days | Tuesday and Friday | Proposed |
| Design | Mobile-first, modern, trustworthy, easy to use | Decided |
| Audience | Desi customers first, also German and international | Decided |
| Meat handling | Partner halal butcher cuts, packs and labels | Proposed |
| Languages | English and German | Proposed |

## 3. Customers

1. **Desi and Muslim students in dorms (launch group).** Price-aware, order by phone, know the cuts they want.
2. **Desi and Muslim families.** Larger and more regular orders.
3. **German and international customers (later focus).** Need short explanations of cuts, spice levels and simple meal boxes.

## 4. Products

### Launch range (proposed)

| Category | Products |
|---|---|
| Chicken | Whole legs and boneless breast fillet, in 2 kg packs. No karahi, curry or biryani cuts |
| Beef | Boneless cubes, nihari cut |
| Mutton | Mixed curry cut, biryani cut |
| Groceries | Basmati rice, flour, lentils, oil |
| Masalas | Biryani, karahi, nihari, tikka |

### Later
- Meal boxes, such as a Biryani Box with meat, rice and masala for 4 people
- Snacks, drinks and frozen items
- Minced meat, only after its stricter cooling rules are covered

### Placeholder prices for the design
These are not real prices.

| Product | Pack | Price | Unit price |
|---|---|---|---|
| Chicken, karahi cut | about 1 kg | €7.99 | €7.99/kg |
| Beef, boneless cubes | about 1 kg | €14.99 | €14.99/kg |
| Mutton, curry cut | about 1 kg | €16.99 | €16.99/kg |
| Basmati rice | 5 kg | €12.99 | €2.60/kg |
| Red lentils | 1 kg | €2.99 | €2.99/kg |
| Biryani masala | 50 g | €1.79 | €35.80/kg |

## 5. How an order works

1. The customer opens the website from WhatsApp, Instagram or a dorm group.
2. They add products and choose a cut, delivery day and payment method.
3. They press "Order now" or "Order via WhatsApp". The website saves the order either way, and the second button also opens a short WhatsApp message.
4. Korbfrisch gets a Telegram and email alert, checks the order and confirms it.
5. Orders close the evening before delivery.
6. All meat orders go to the butcher as one combined list.
7. Sealed packs are collected on delivery day and delivered chilled.
8. The customer pays by cash or bank transfer.

**Weekly rhythm (proposed)**

| Delivery | Order deadline |
|---|---|
| Tuesday | Monday, 6 pm |
| Friday | Thursday, 6 pm |

**Rules (proposed):** €30 minimum order and €2 delivery fee. The final meat price depends on the packed weight and is confirmed on WhatsApp.

### Example WhatsApp order

```text
Hello Korbfrisch! I placed order KF-1042.
Delivery: Friday
Estimated total: €36.76
```

The item list stays in the admin panel and is left out of the message because of WhatsApp's raw meat rules (see section 8).

## 6. Website, version 1

### Included
- Home page with next delivery day and order deadline
- Shop with search, categories and availability
- Product page with price, price per kg, cut selector and origin
- Basket and one-page checkout
- Two order buttons: "Order now" and "Order via WhatsApp"
- German and English switch
- Matching products on the product page and in the basket
- "Order again" from the last order on the same phone, without an account
- Pages for delivery and payment, questions, contact, and halal and origin. The halal page appears once the butcher and certificate are known
- Link preview for WhatsApp and dorm groups
- Legal pages
- Admin panel for orders, products, prices, photos and delivery dates
- Shop settings in the admin panel: minimum order, delivery fee, free delivery from an amount, most orders per delivery day, shop notice
- List of registered customers in the admin panel, with their orders. Guests are not listed
- Coupons: percentage, fixed amount or free delivery, with dates and limits, shared as a link. The founder only sends offers to people who agreed to receive them
- Butcher list and reports: today's orders, confirmed orders, orders by source, sales and unpaid orders
- Telegram and email alerts for new orders and messages
- Light and dark look. It follows the device until someone chooses
- Contact page with a form, WhatsApp, Telegram, phone and email. Messages are saved first, also when they are sent on through a chat. No bot takes orders in a chat
- Optional customer login with a code by email: saved details, several addresses and past orders, including earlier guest orders with the same email address. Guests order as before

### Not included yet
- Online payment
- Live stock counts
- Live delivery tracking
- Native mobile app

### Phone requirements
- Designed at 390 px wide and working at 360 px
- From 1024 px, a desktop view: categories, product grid and basket side by side
- Main action always within thumb reach
- Tap targets of at least 48 px and text of at least 16 px
- Fast loading on mobile data

### Technology (decided)
- **Frontend:** Next.js, TypeScript, Tailwind, shadcn/ui, next-intl
- **Backend:** FastAPI (Python)
- **Database:** PostgreSQL
- **Images:** Railway storage bucket, with originals backed up elsewhere
- **Hosting:** Railway, EU region

The data model, order statuses and technical details are in the [version 1 design](docs/superpowers/specs/2026-12-24-korbfrisch-v1-design.md).

## 7. Design direction

- Calm, fresh and modern, like a good neighbourhood market
- Aubergine and saffron on warm cream, as in the [mobile design](docs/design/mobile-iteration-1.html)
- WhatsApp green only on the WhatsApp button
- Simple wordmark with a small basket idea
- Clean food photos, with no blood, carcasses or live animals
- Price per kg shown beside every price
- No invented reviews, ratings or certification logos

## 8. WhatsApp Business

- Use a separate phone number.
- Use quick replies for common questions and labels for order status.
- Do not put meat in the WhatsApp catalogue. [Meta's Commerce Policy](https://www.facebook.com/policies_center/commerce/animals) lists raw meat as not permitted, and [WhatsApp's business policy](https://whatsappbusiness.com/policy/) applies it to other commerce on WhatsApp too, so orders in chat also carry a risk.
- Use a quick reply that points people to the website to order.
- Only message people who have opted in.

## 9. Numbers to test

All figures are assumptions, before tax and insurance. Costs are €15 fuel plus €1 packaging per order. Delivery fees are not included.

| Per delivery day | Small | Good |
|---|---|---|
| Orders | 15 | 40 |
| Average order | €30 | €40 |
| Sales | €450 | €1,600 |
| Margin | 18% | 20% |
| Gross profit | €81 | €320 |
| Fuel and packaging | €30 | €55 |
| Left over | €51 | €265 |
| Total hours worked | 10 | 12 |
| Per hour | about €5 | about €22 |

**Check against the pilot targets:** 25 orders of €35 at an 18–20% margin leave about €118–135 per delivery day before delivery fees. Over 11 hours that is about €11–12 per hour, or about €15–17 with the €2 fee.

**Main lesson:** the number of orders per stop decides whether this works. Start with 2 or 3 dorms.

## 10. Competitors

| Competitor | What they do |
|---|---|
| Reinweide | Ships chilled halal meat to Nuremberg. Chicken breast listed at €21.80/kg |
| FleischWolf Tandoor | Halal meat and tandoor bread delivered through Wolt in Nuremberg |
| Local halal butchers and desi shops | Walk-in purchase, prices still to be compared |

**Possible advantages:** desi cuts, meat and groceries in one order, WhatsApp service, and low-cost shared drop-offs at dorms.

## 11. Legal and safety checklist

This is not legal advice. Confirm each point with the responsible office before the first sale. The launch checklist in the admin panel asks for the same points, and the shop cannot be opened before they are done.

- [ ] Register as a food business with the city of Nuremberg before starting (free of charge)
- [ ] Register the trade (Gewerbeanmeldung)
- [ ] If a residence permit applies, check that it allows this type of self-employment
- [ ] Ask the Handwerkskammer whether selling only sealed packs from a butcher avoids the master butcher requirement
- [ ] Ask the Lebensmittelüberwachung about training, health instruction (IfSG § 43), HACCP records and vehicle rules
- [ ] Keep poultry at 4 °C or below and other hoofed-animal meat at 7 °C or below, and record temperatures
- [ ] Never store customer meat in a dorm room or home fridge
- [ ] Get a written agreement and halal certificate from the butcher
- [ ] Add Impressum, privacy policy, terms and returns information to the website
- [ ] Mention in the privacy policy that the basket and last order are stored on the customer's phone
- [ ] Show price per kg, ingredients, allergens and origin where required
- [ ] Check car insurance for commercial deliveries
- [ ] Get business liability insurance quotes
- [ ] Ask a tax adviser or the Finanzamt about VAT and bookkeeping, including the €25,000 small-business limit. The pilot targets (about €1,750 a week) could pass it in about 14 weeks
- [ ] Check the order button wording and when the contract is made
- [ ] Ask whether a right of withdrawal applies to regular delivery rounds (§ 312 (2) no. 8 and § 312g BGB). If yes, the website needs a "Vertrag widerrufen" function (§ 356a BGB)
- [ ] Check which products need a nutrition table, and whether fresh meat is exempt
- [ ] Have the drafts of the legal pages checked by a lawyer or a legal text service
- [ ] Ask how long order and customer data must be kept
- [ ] Ask what an offer with a coupon must state, and what consent is needed before sending offers by WhatsApp

## 12. Name and brand checklist

- [x] No registry entry found for korbfrisch.de on 24 December 2026
- [x] No registry entry found for korbfrisch.com on 24 December 2026
- [ ] Search DPMAregister for trademarks
- [ ] Search EUIPO for trademarks
- [ ] Check the Instagram handle
- [ ] Register korbfrisch.de

## 13. Main risks

| Risk | How to reduce it |
|---|---|
| Too few orders per delivery | Minimum order, few areas, collect commitments first |
| WhatsApp blocks the number | Orders saved on the website, short messages without items, direct website ordering |
| Meat gets too warm | Butcher pickup on delivery day, cool boxes, thermometers |
| Legal problem with selling meat | Written answers from the authorities before launch |
| Customers cancel or do not pay | Clear deadline, bank transfer before delivery for large orders |
| Butcher is unreliable | Agree quality and pickup times, keep a second butcher ready |
| Too much manual work | Combined order list, then automate the slowest step |

## 14. Roadmap

### Phase 1: check the idea
- [ ] Visit 2 or 3 halal butchers and compare reseller prices
- [ ] Compare prices with local shops and online competitors
- [ ] Share a sample price list in dorm groups
- [ ] Get at least 20 people to commit to one delivery day
- [ ] Clear the legal checklist

### Phase 2: design and demo
- [x] Create the first mobile design in Claude Design
- [ ] Test it with 5 people on their own phones
- [ ] Build the demo website with both order buttons
- [x] Build the admin panel, alerts, butcher list and reports

### Phase 3: pilot
- [ ] Deliver to 2 or 3 dorms for 4 weeks
- [ ] Track orders, margin, hours, complaints and repeat customers

### Phase 4: improve
- [ ] Add meal boxes and more groceries
- [ ] Consider online payment and new delivery areas

## 15. How to measure the pilot

These targets are proposals.

- At least 25 orders per delivery day by week 4
- At least 40% of customers order again within 4 weeks
- Average order of €35 or more
- No delivery above the temperature limits
- At least €15 left per hour worked, before tax

## 16. Open questions

1. Which butcher will be the partner, and at what prices?
2. Which dorms and areas in Nuremberg, Fürth and Erlangen come first? Does one car reach all three cities on the same day, and do the fuel costs still fit?
3. Who does the driving, packing and customer service?
4. How much money is available to start?
5. Are the €30 minimum, €2 delivery fee and 6 pm deadlines right?
6. What happens if the packed weight differs from the order? Proposed: never more than 10% above the estimate without asking.

## 17. Sources

- [City of Nuremberg: food business registration](https://www.nuernberg.de/internet/stadtportal/behoerdenwegweiser/dienstleistung/meldung_lebensmittelunternehmen.html)
- [Neumünster leaflet: requirements for selling fresh meat](https://www.neumuenster.de/fileadmin/neumuenster.de/media/buergerservice/formulare/veterinaeramt/Aktuell_2022_23/MB-05-018-NMS_V30_Anforderungen_Frischfleischverkauf.pdf) (another city, so confirm locally)
- [Deutsche Handwerks Zeitung: master butcher ruling on unpacked meat](https://www.deutsche-handwerks-zeitung.de/?p=143740)
- [Existenzgründungsportal: self-employment for international students](https://www.existenzgruendungsportal.de/Redaktion/DE/BMWK-Infopool/Antworten/Gruendungsplanung/Student-aus-dem-Ausland-selbstaendig-waehrend-des-Studiums)
- [Händlerbund: selling food online](https://www.haendlerbund.de/de/news/aktuelles/wissenssnack/lebensmittel-verkaufen)
- [WhatsApp Business Messaging Policy](https://whatsappbusiness.com/policy/)
- [Third-party copy of the WhatsApp Commerce Policy](https://docs.rasayel.io/whatsapp-commerce-policy)
- [Reinweide: Nuremberg delivery](https://reinweide.de/en/pages/halal-fleisch/nuernberg)
- [FleischWolf Tandoor on Wolt](https://wolt.com/de/deu/nuremberg/venue/fleischwolf-tandoor)
