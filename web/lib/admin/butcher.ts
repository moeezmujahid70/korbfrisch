import { createTranslator } from "next-intl";
import type { Locale } from "@/lib/api";
import { formatDay, formatPack, itemName } from "@/lib/format";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import type { ButcherLine, ButcherList } from "./types";

export function lineName(line: ButcherLine, locale: Locale): string {
  return itemName(line, { name_de: line.option_name_de, name_en: line.option_name_en }, locale);
}

export function linePacks(line: ButcherLine, locale: Locale): string {
  const pack = formatPack(line.pack_amount, "g", locale);
  const t = createTranslator({ locale, messages: locale === "de" ? de : en });
  return `${line.packs} × ${line.approx ? t("common.about", { pack }) : pack}`;
}

/** The list as plain text for the clipboard. */
export function butcherText(list: ButcherList, locale: Locale): string {
  const t = createTranslator({ locale, messages: locale === "de" ? de : en });
  return [
    `Korbfrisch, ${formatDay(list.date, locale)}`,
    ...list.lines.map(
      (line) =>
        `${lineName(line, locale)}: ${linePacks(line, locale)} = ${formatPack(line.total_g, "g", locale)}`,
    ),
    `${t("admin.butcher.total")}: ${formatPack(list.total_g, "g", locale)}`,
  ]
    .join("\n")
    .replaceAll("\u00a0", " ");
}
