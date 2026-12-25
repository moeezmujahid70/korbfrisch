import type { Locale, PackUnit } from "./api";

const TAG = { de: "de-DE", en: "en-IE" } as const;

export function formatMoney(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(TAG[locale], { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
}

export function formatPerKg(cents: number, unit: PackUnit, locale: Locale): string {
  return `${formatMoney(cents, locale)}/${unit === "g" ? "kg" : "l"}`;
}

export function formatPack(amount: number, unit: PackUnit, locale: Locale): string {
  const large = amount >= 1000;
  const number = new Intl.NumberFormat(TAG[locale], { maximumFractionDigits: 3 }).format(
    large ? amount / 1000 : amount,
  );
  return `${number}\u00a0${large ? (unit === "g" ? "kg" : "l") : unit}`;
}

function dayParts(date: Date, locale: Locale, timeZone: string) {
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(TAG[locale], { ...options, timeZone }).format(date);
  return {
    weekday: part({ weekday: "long" }),
    date: `${Number.parseInt(part({ day: "numeric" }), 10)}${locale === "de" ? "." : ""} ${part({ month: "long" })}`,
  };
}

export function formatDay(isoDate: string, locale: Locale): string {
  const { weekday, date } = dayParts(new Date(`${isoDate}T12:00:00Z`), locale, "UTC");
  return `${weekday}, ${date}`;
}

/** Like formatDay, but with the year instead of the weekday. */
export function formatDate(isoDate: string, locale: Locale): string {
  return new Intl.DateTimeFormat(TAG[locale], { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${isoDate}T12:00:00Z`),
  );
}

/** Like 2027-03-28, to compare with a delivery day. */
export const berlinDay = (moment: Date): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(moment);

/** The date of a moment, in Berlin. */
export function formatDateOf(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(TAG[locale], {
    dateStyle: "long",
    timeZone: "Europe/Berlin",
  }).format(new Date(iso));
}

export function formatDeadline(iso: string, locale: Locale): string {
  const moment = new Date(iso);
  const { weekday, date } = dayParts(moment, locale, "Europe/Berlin");
  const [hour, minute] = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  })
    .format(moment)
    .split(":");
  const minutes = minute === "00" ? "" : `:${minute}`;
  if (locale === "de") return `${weekday}, ${date}, ${Number(hour)}${minutes} Uhr`;
  const hour12 = Number(hour) % 12 || 12;
  return `${weekday} ${date}, ${hour12}${minutes} ${Number(hour) < 12 ? "am" : "pm"}`;
}

type Named = { name_de: string; name_en: string };
type MaybeNamed = { name_de: string | null; name_en: string | null };

export function itemName(product: Named, option: MaybeNamed, locale: Locale): string {
  const cut = option[`name_${locale}`];
  return cut ? `${product[`name_${locale}`]}, ${cut}` : product[`name_${locale}`];
}
