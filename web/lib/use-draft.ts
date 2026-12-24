"use client";

import { useSyncExternalStore } from "react";
import { type CheckoutDraft, EMPTY_DRAFT, parseDraft } from "./checkout";
import { createStored } from "./stored";

const stored = createStored("korbfrisch.checkout", () => sessionStorage, parseDraft);

/** The customer's details, kept until the tab is closed. */
export function useDraft(): {
  draft: CheckoutDraft;
  update: (changes: Partial<CheckoutDraft>) => void;
} {
  const draft = useSyncExternalStore(stored.subscribe, stored.read, () => EMPTY_DRAFT);
  return { draft, update: (changes) => stored.write({ ...stored.read(), ...changes }) };
}
