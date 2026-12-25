import type { Catalogue } from "./api";

export type Chat = { url: string; placeholder: boolean };
type Shop = Pick<Catalogue, "info" | "settings">;

/** The start pages of WhatsApp and Telegram stand in while the demo has no accounts yet. */
const chat = (base: string, name: string | null, demo: boolean): Chat | null =>
  name || demo ? { url: base + (name ?? ""), placeholder: !name } : null;

export const whatsappChat = ({ settings }: Pick<Catalogue, "settings">) =>
  chat("https://wa.me/", settings.whatsapp_number, settings.demo_mode);

export const telegramChat = ({ info, settings }: Shop) =>
  chat("https://t.me/", info.telegram, settings.demo_mode);

export const withText = (url: string, text: string) => `${url}?text=${encodeURIComponent(text)}`;
