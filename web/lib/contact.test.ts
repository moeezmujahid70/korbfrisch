import { expect, test } from "vitest";
import { telegramChat, whatsappChat, withText } from "./contact";
import { catalogue } from "./fixtures";

const shop = (demo: boolean, whatsapp: string, telegram: string | null) => ({
  ...catalogue,
  settings: { ...catalogue.settings, demo_mode: demo, whatsapp_number: whatsapp },
  info: { ...catalogue.info, telegram },
});

test("real links", () => {
  const known = shop(false, "4915100000000", "korbfrisch");
  expect(whatsappChat(known)).toEqual({
    url: "https://wa.me/4915100000000",
    placeholder: false,
  });
  expect(telegramChat(known)).toEqual({ url: "https://t.me/korbfrisch", placeholder: false });
});

test("the demo has placeholders that reach nobody", () => {
  expect(whatsappChat(shop(true, "", null))).toEqual({ url: "https://wa.me/", placeholder: true });
  expect(telegramChat(shop(true, "", null))).toEqual({ url: "https://t.me/", placeholder: true });
});

test("an open shop never shows placeholders", () => {
  expect(whatsappChat(shop(false, "", null))).toBeNull();
  expect(telegramChat(shop(false, "", null))).toBeNull();
});

test("a text is filled in", () => {
  expect(withText("https://t.me/korbfrisch", "Hi & hello?")).toBe(
    "https://t.me/korbfrisch?text=Hi%20%26%20hello%3F",
  );
});
