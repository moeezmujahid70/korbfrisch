import type { Basket } from "./basket";
import type { Order, OrderItem, PaymentMethod } from "./api";
import { type CheckoutDraft, EMPTY_DRAFT } from "./checkout";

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

/**
 * What the current person may see of the draft in this tab. A guest's own typing stays when they
 * log in. Details of an account never pass to a guest or to another account.
 */
export function ownDraft(draft: CheckoutDraft, account: Account | null): CheckoutDraft {
  if (draft.filledFor === (account?.email ?? "")) return draft;
  const base = draft.filledFor ? EMPTY_DRAFT : draft;
  return account ? { ...base, ...detailsFrom(account) } : base;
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
