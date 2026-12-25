import type { PaymentMethod } from "./api";
import type { Basket } from "./basket";

export type CheckoutDraft = {
  name: string;
  phone: string;
  email: string;
  address: string;
  room: string;
  note: string;
  website: string; // hidden field that only bots fill in
  deliveryDayId: number | null;
  paymentMethod: PaymentMethod;
  /** The total the customer last saw and accepted. */
  agreedTotalCents: number | null;
  clientToken: string;
  /** The order content that clientToken belongs to. */
  tokenContent: string;
  /** The token of an order that was sent but not answered. It may already be saved. */
  unanswered: string;
  /** The account whose details were filled in. */
  filledFor: string;
};

export type DraftError = "name" | "phone" | "email" | "address" | "day";

export const EMPTY_DRAFT: CheckoutDraft = {
  name: "",
  phone: "",
  email: "",
  address: "",
  room: "",
  note: "",
  website: "",
  deliveryDayId: null,
  paymentMethod: "cash",
  agreedTotalCents: null,
  clientToken: "",
  tokenContent: "",
  unanswered: "",
  filledFor: "",
};

/** Quick checks for the form. The server has the final say. */
export function validateDraft(
  draft: CheckoutDraft,
): Partial<Record<keyof CheckoutDraft, DraftError>> {
  const errors: Partial<Record<keyof CheckoutDraft, DraftError>> = {};
  if (!draft.name.trim()) errors.name = "name";
  if (draft.phone.replace(/\D/g, "").length < 6) errors.phone = "phone";
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
    errors.email = "email";
  }
  if (!draft.address.trim()) errors.address = "address";
  if (draft.deliveryDayId === null) errors.deliveryDayId = "day";
  return errors;
}

/** crypto.randomUUID is missing on plain http, for example when testing on a phone. */
function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

const contentOf = (draft: CheckoutDraft, basket: Basket, coupon: string | null) =>
  JSON.stringify([
    { ...draft, agreedTotalCents: null, clientToken: "", tokenContent: "", unanswered: "" },
    basket,
    ...(coupon ? [coupon] : []),
  ]);

/** Sending exactly this order again finds it, even if it could not be ordered any more. */
export const isUnanswered = (
  draft: CheckoutDraft,
  basket: Basket,
  coupon: string | null = null,
): boolean =>
  draft.unanswered !== "" &&
  draft.unanswered === draft.clientToken &&
  draft.tokenContent === contentOf(draft, basket, coupon);

/**
 * Retrying the same order keeps its token, so the server saves it once.
 * Any change makes it a new order.
 */
export function withToken<D extends CheckoutDraft>(
  draft: D,
  basket: Basket,
  coupon: string | null = null,
): D {
  const content = contentOf(draft, basket, coupon);
  if (draft.clientToken && draft.tokenContent === content) return draft;
  return { ...draft, clientToken: randomToken(), tokenContent: content };
}

export function parseDraft(raw: string | null): CheckoutDraft {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw ?? "") ?? {};
  } catch {
    return EMPTY_DRAFT;
  }
  const text = (key: keyof CheckoutDraft) => (typeof data[key] === "string" ? data[key] : "");
  const whole = (key: keyof CheckoutDraft) =>
    Number.isInteger(data[key]) ? (data[key] as number) : null;
  return {
    name: text("name"),
    phone: text("phone"),
    email: text("email"),
    address: text("address"),
    room: text("room"),
    note: text("note"),
    website: text("website"),
    deliveryDayId: whole("deliveryDayId"),
    paymentMethod: data.paymentMethod === "bank_transfer" ? "bank_transfer" : "cash",
    agreedTotalCents: whole("agreedTotalCents"),
    clientToken: text("clientToken"),
    tokenContent: text("tokenContent"),
    unanswered: text("unanswered"),
    filledFor: text("filledFor"),
  };
}
