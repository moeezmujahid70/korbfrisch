import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("app/globals.css", "utf8");
const read = (part: string) =>
  Object.fromEntries(
    [...part.matchAll(/--((?:background-)?color-[a-z-]+): (#[0-9a-f]{6});/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
const [lightPart, darkPart] = css.split("@variant dark");
const light = read(lightPart);
const looks = { light, dark: { ...light, ...read(darkPart ?? "") } };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const PAIRS: [text: string, backgrounds: string[], minimum: number][] = [
  ["ink", ["cream", "white", "sand", "lilac", "saffron-soft"], 4.5],
  ["muted", ["cream", "white", "sand", "lilac"], 4.5],
  ["aubergine", ["cream", "white", "sand", "lilac", "saffron-soft"], 4.5],
  ["white", ["aubergine", "footer", "ink", "telegram"], 4.5],
  ["saffron", ["aubergine"], 3],
  ["saffron-ink", ["saffron-soft", "cream", "white"], 4.5],
  ["saffron-text", ["saffron"], 4.5],
  ["whatsapp-ink", ["whatsapp"], 4.5],
  ["field", ["cream", "white"], 3],
];

for (const [look, colours] of Object.entries(looks)) {
  test.each(PAIRS)(`${look}: %s is readable`, (text, backgrounds, minimum) => {
    for (const name of backgrounds) {
      const background = colours[`background-color-${name}`] ?? colours[`color-${name}`];
      const ratio = contrast(colours[`color-${text}`], background);
      expect(ratio, `${text} on ${name}`).toBeGreaterThanOrEqual(minimum);
    }
  });
}

test("the dark look is dark", () => {
  expect(luminance(looks.dark["color-cream"])).toBeLessThan(0.02);
});
