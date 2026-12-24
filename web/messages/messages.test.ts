import { expect, test } from "vitest";
import de from "./de.json";
import en from "./en.json";

function entries(value: object, prefix = ""): [string, string][] {
  return Object.entries(value).flatMap(([key, v]) =>
    typeof v === "string" ? [[prefix + key, v]] : entries(v, `${prefix}${key}.`),
  ) as [string, string][];
}

const withoutPluralWording = (text: string) => text.replace(/(=\d+|one|other) \{[^{}]*\}/g, "");
const placeholders = (text: string) =>
  [...withoutPluralWording(text).matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();

test("both languages have the same texts with the same placeholders", () => {
  const german = new Map(entries(de));
  const english = new Map(entries(en));
  expect([...german.keys()].sort()).toEqual([...english.keys()].sort());
  for (const [key, text] of english) {
    expect(placeholders(german.get(key)!), key).toEqual(placeholders(text));
  }
});

test("no text is empty", () => {
  for (const [key, text] of [...entries(de), ...entries(en)]) {
    expect(text.trim(), key).not.toBe("");
  }
});
