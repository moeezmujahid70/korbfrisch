/** "7,99" and "7.99" are 799 cents. Anything unclear, like "1.299", is null. */
export function parseEuro(text: string): number | null {
  const match = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(text.replace(/[\s\u00a0€]/g, ""));
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

export function parseGrams(text: string): number | null {
  const match = /^(\d{1,6})g?$/.exec(text.replace(/\s/g, ""));
  const grams = match ? Number(match[1]) : 0;
  return grams >= 1 && grams <= 100_000 ? grams : null;
}

/** A preview. The API calculates the price that is saved in the same way. */
export function finalPriceCents(unitPriceCents: number, packAmount: number, grams: number): number {
  return Math.floor((unitPriceCents * grams * 2 + packAmount) / (packAmount * 2));
}

/** For a text field: 799 becomes "7,99" in German and "7.99" in English. */
export function euroText(cents: number, locale: "de" | "en"): string {
  return (cents / 100).toFixed(2).replace(".", locale === "de" ? "," : ".");
}
