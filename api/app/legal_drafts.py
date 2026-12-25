"""First drafts of the legal pages, for a lawyer or a legal text service to check.

They describe what this software does. Everything that is open is marked with [[...]], and
a text cannot be published while such a mark is left. "## " starts a heading, "- " a list item.
"""

IMPRINT_DE = """\
## Angaben gemäß § 5 DDG

[[Vollständiger Name und gegebenenfalls Firmenname]]
[[Straße und Hausnummer]]
[[Postleitzahl und Ort]]

## Kontakt

Telefon: [[Telefonnummer]]
E-Mail: [[E-Mail-Adresse]]

## Weitere Angaben

[[Falls vorhanden: Rechtsform und Vertretung, Registereintrag, Umsatzsteuer-Identifikationsnummer, \
zuständige Behörde. Sonst diesen Abschnitt löschen.]]"""

IMPRINT_EN = """\
## Information under § 5 DDG (German Digital Services Act)

[[Full name and business name, if there is one]]
[[Street and number]]
[[Postcode and city]]

## Contact

Phone: [[phone number]]
Email: [[email address]]

## Further information

[[If they exist: legal form and representative, register entry, VAT identification number, \
responsible authority. Otherwise delete this section.]]"""

PRIVACY_DE = """\
## Verantwortlich

[[Name, Anschrift, E-Mail-Adresse und Telefonnummer wie im Impressum]]

## Wenn du bestellst

Wir speichern deinen Namen, deine Telefonnummer, deine Lieferadresse, deine Bestellung, \
Liefertag und Zahlungsart. E-Mail-Adresse, Zimmer und Anmerkung sind freiwillig. \
Einen eingelösten Gutschein speichern wir mit der Bestellung. Wir brauchen \
diese Angaben, um deine Bestellung zu bestätigen, zu liefern und abzurechnen (Art. 6 Abs. 1 \
Buchst. b DSGVO).

Beim Metzger geben wir nur Mengen in Auftrag, keine Namen, Telefonnummern oder Adressen.

## Wenn du uns schreibst

Beim Kontaktformular speichern wir deinen Namen, deine Telefonnummer oder E-Mail-Adresse und \
deine Nachricht, um dir zu antworten (Art. 6 Abs. 1 Buchst. b und f DSGVO). Wenn du die Nachricht \
über WhatsApp oder Telegram sendest, gelten dort zusätzlich deren Datenschutzregeln.

## Kundenkonto (freiwillig)

Du kannst ohne Konto bestellen. Wenn du dich anmeldest, speichern wir deine E-Mail-Adresse, deine \
Angaben für die nächste Bestellung, zum Beispiel deine Adressen, und die Zuordnung deiner \
Bestellungen (Art. 6 Abs. 1 Buchst. b DSGVO). Auch frühere Bestellungen mit derselben \
E-Mail-Adresse ordnen wir deinem Konto zu. Zum Anmelden schicken wir dir einen Code per E-Mail. \
Wir können \
die Angaben und Bestellungen deines Kontos einsehen, um Bestellungen zu bearbeiten und Fragen zu \
beantworten. Du kannst das Konto jederzeit selbst löschen. Deine Bestellungen bleiben dann ohne \
Verbindung zum Konto gespeichert. Meldest du dich später mit derselben E-Mail-Adresse wieder an, \
findest du sie wieder.

## Speicherdauer

[[Wie lange Bestellungen und Kundendaten aufbewahrt und wann sie gelöscht werden. Mit \
Steuerberatung klären.]]

## Auf deinem Gerät

Dein Warenkorb und deine letzte Bestellung (nur Produkte und Mengen) bleiben im Speicher deines \
Browsers, bis du sie löschst. Deine Angaben im Bestellformular bleiben dort nur, bis du den Tab \
schließt. Wenn du dich anmeldest, hält dich ein notwendiges Cookie bis zu 90 Tage angemeldet. Wenn \
du die helle oder dunkle Darstellung wählst, merkt sich ein Cookie das bis zu einem Jahr. \
Ein Gutschein bleibt im Speicher deines Browsers, bis du ihn nutzt oder entfernst. Wir \
nutzen keine Werbe- oder Analyse-Cookies.

## Aufruf der Website

Beim Aufruf wird deine IP-Adresse verarbeitet, um die Seite auszuliefern. Beim Bestellen und \
Anmelden nutzen wir sie kurzzeitig, um Missbrauch zu verhindern (Art. 6 Abs. 1 Buchst. f DSGVO).

## Dienste, die wir nutzen

- Railway (Hosting und Datenbank, Server in Amsterdam): [[Vertrag zur Auftragsverarbeitung und \
mögliche Übermittlung in die USA prüfen und beschreiben]]
- WhatsApp (nur, wenn du uns dort schreibst): [[Anbieter und Datenübermittlung beschreiben]]
- Telegram (wenn du uns dort schreibst, und für interne Hinweise ohne Namen, Telefonnummer oder \
Adresse): [[prüfen oder löschen, falls nicht genutzt]]
- Brevo (Bestätigung und Anmeldecode per E-Mail, wenn du eine E-Mail-Adresse angibst): \
[[prüfen oder löschen, falls nicht genutzt]]

## Deine Rechte

Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und \
Datenübertragbarkeit. Du kannst einer Verarbeitung auf Grundlage berechtigter Interessen \
widersprechen. Außerdem kannst du dich bei einer Datenschutzaufsichtsbehörde beschweren.

[[Zuständige Aufsichtsbehörde mit Anschrift eintragen]]"""

PRIVACY_EN = """\
## Who is responsible

[[Name, address, email address and phone number as in the imprint]]

## When you order

We save your name, phone number, delivery address, order, delivery day and payment method. Email \
address, room and note are optional. If you use a coupon, we save it with the order. \
We need these details to confirm, deliver and bill your \
order (Art. 6(1)(b) GDPR).

We only give the butcher quantities, no names, phone numbers or addresses.

## When you write to us

With the contact form, we save your name, phone number or email address and your message to answer \
you (Art. 6(1)(b) and (f) GDPR). If you send the message through WhatsApp or Telegram, their \
privacy rules apply there as well.

## Customer account (optional)

You can order without an account. If you log in, we save your email address, your details for the \
next order, for example your addresses, and which orders are yours (Art. 6(1)(b) GDPR). We also \
add earlier orders with the same email address. To log in, we send you a code by email. \
We can see the details and orders of your account to handle orders and answer questions. You can \
delete the account yourself at any time. Your orders then stay saved without a link to the \
account. If you log in again later with the same email address, you find them again.

## How long we keep it

[[How long orders and customer data are kept and when they are deleted. Clarify with a tax \
adviser.]]

## On your device

Your basket and your last order (products and quantities only) stay in your browser's storage \
until you delete them. What you type into the order form stays there only until you close the \
tab. If you log in, a necessary cookie keeps you logged in for up to 90 days. If you \
choose the light or dark look, a cookie remembers it for up to a year. \
A coupon stays in your browser's storage until you use or remove it. We use no \
advertising or analytics cookies.

## Visiting the website

Your IP address is processed to deliver the page. When you order or log in, we use it for a \
short time to prevent abuse (Art. 6(1)(f) GDPR).

## Services we use

- Railway (hosting and database, servers in Amsterdam): [[check and describe the data processing \
agreement and a possible transfer to the USA]]
- WhatsApp (only if you write to us there): [[describe the provider and the data transfer]]
- Telegram (if you write to us there, and for internal alerts without name, phone number or \
address): [[check, or delete if not used]]
- Brevo (confirmation and login code by email, if you enter an email address): \
[[check, or delete if not used]]

## Your rights

You have the right to access, correct and delete your data, to restrict its processing and to \
receive it in a portable form. You can object to processing based on legitimate interests. You \
can also complain to a data protection authority.

[[Add the responsible authority with its address]]"""

TERMS_DE = """\
## Anbieter

[[Name und Anschrift wie im Impressum]]

## Bestellung und Vertrag

Deine Bestellung über die Website ist eine Anfrage. Der Vertrag kommt zustande, wenn wir sie \
bestätigen. [[Vertragsschluss und Beschriftung des Bestellknopfs rechtlich prüfen lassen]]

## Preise und Gewicht

Alle Preise sind Endpreise in Euro. [[Angabe zur Umsatzsteuer oder Kleinunternehmerregelung]]

Bei Fleisch kann das gepackte Gewicht leicht abweichen. Der voraussichtliche Preis steht in der \
Bestellung. Den endgültigen Preis nennen wir dir nach dem Packen. [[Regel für Abweichungen \
festlegen, zum Beispiel höchstens 10 % mehr ohne Rückfrage]]

## Mindestbestellwert und Lieferung

Mindestbestellwert, Liefergebühr, Liefertage und Bestellschluss stehen vor der Bestellung auf \
der Website. Wir liefern nur in unserem Liefergebiet. [[Liefergebiet und Uhrzeiten. Was \
passiert, wenn niemand da ist?]]

## Zahlung

Du zahlst bar bei der Lieferung oder per Überweisung. [[Frist für die Überweisung]]

## Stornieren

[[Bis wann und wie kann eine Bestellung storniert werden?]]

## Mängel

Es gelten die gesetzlichen Rechte bei Mängeln. Bitte prüfe gekühlte Ware gleich bei der Lieferung \
und melde dich schnell, wenn etwas nicht stimmt."""

TERMS_EN = """\
## Seller

[[Name and address as in the imprint]]

## Order and contract

Your order on the website is a request. The contract is made when we confirm it. [[Have the \
moment of the contract and the text of the order button checked]]

## Prices and weight

All prices are final prices in euros. [[Note on VAT or the small-business rule]]

The packed weight of meat can differ slightly. The order shows the estimated price. We tell you \
the final price after packing. [[Set a rule for differences, for example at most 10% more \
without asking]]

## Minimum order and delivery

The website shows the minimum order, delivery fee, delivery days and order deadline before you \
order. We only deliver in our delivery area. [[Delivery area and times. What happens if nobody \
is there?]]

## Payment

You pay cash on delivery or by bank transfer. [[Deadline for the transfer]]

## Cancelling

[[Until when and how can an order be cancelled?]]

## Defects

The statutory rights for defects apply. Please check chilled goods right at delivery and contact \
us quickly if something is wrong."""

RETURNS_DE = """\
## Etwas stimmt nicht?

Melde dich bitte so schnell wie möglich mit deiner Bestellnummer, am besten mit einem Foto. \
Deine gesetzlichen Rechte bei Mängeln gelten immer.

Kontakt: [[Telefonnummer und E-Mail-Adresse]]

## Widerrufsrecht

[[Rechtlich klären: Gilt für regelmäßige Lieferfahrten mit Lebensmitteln ein Widerrufsrecht (§ 312 \
Abs. 2 Nr. 8 und § 312g BGB)? Falls ja, gehören hierher die Widerrufsbelehrung, das \
Muster-Formular und die Ausnahmen für schnell verderbliche und versiegelte Waren. Dann braucht \
die Website auch die Funktion „Vertrag widerrufen“ (§ 356a BGB).]]"""

RETURNS_EN = """\
## Something is wrong?

Please contact us as soon as possible with your order number, ideally with a photo. Your \
statutory rights for defects always apply.

Contact: [[phone number and email address]]

## Right of withdrawal

[[Legal question: does a right of withdrawal apply to regular delivery rounds with food (§ 312 (2) \
no. 8 and § 312g BGB)? If so, the withdrawal notice, the model form and the exceptions for \
perishable and sealed goods belong here. The website then also needs a "withdraw from contract" \
function (§ 356a BGB).]]"""

DRAFTS = {
    "imprint": (IMPRINT_DE, IMPRINT_EN),
    "privacy": (PRIVACY_DE, PRIVACY_EN),
    "terms": (TERMS_DE, TERMS_EN),
    "returns": (RETURNS_DE, RETURNS_EN),
}
