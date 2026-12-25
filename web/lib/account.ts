import type { Basket } from "./basket";
import type { Order, OrderItem, PaymentMethod } from "./api";
import type { CheckoutDraft } from "./checkout";

export type AccountDetails = {
  name: string | null;
  phone: string | null;
  address: string | null;
  room: string | null;
  payment_method: PaymentMethod | null;
};
export type Account = AccountDetails & { email: string };
export type AccountOrder = Omit<Order, "items"> & {
  created_at: string;
  items: (OrderItem & { option_id: number })[];
};

export const hasDetails = (account: AccountDetails) =>
  !!(account.name || account.phone || account.address);

/** For the order form. Saved details replace all typed ones, so two addresses never mix. */
export function detailsFrom(account: Account): Partial<CheckoutDraft> {
  const login = { filledFor: account.email, email: account.email };
  if (!hasDetails(account)) return login;
  return {
    ...login,
    name: account.name ?? "",
    phone: account.phone ?? "",
    address: account.address ?? "",
    room: account.room ?? "",
    paymentMethod: account.payment_method ?? "cash",
  };
}

export const detailsOf = (draft: CheckoutDraft): AccountDetails => ({
  name: draft.name,
  phone: draft.phone,
  address: draft.address,
  room: draft.room,
  payment_method: draft.paymentMethod,
});

export const basketOf = (items: AccountOrder["items"]): Basket =>
  Object.fromEntries(items.map((item) => [item.option_id, item.quantity]));
