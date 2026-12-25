"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ownDraft } from "./account";
import { useAccount } from "./basket-context";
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

/** The draft for showing and ordering. Only ever contains details of the current person. */
export function useOwnDraft(): ReturnType<typeof useDraft> {
  const account = useAccount();
  const { draft } = useDraft();
  useEffect(() => {
    const saved = stored.read();
    const own = ownDraft(saved, account);
    if (own !== saved) stored.write(own);
  }, [draft, account]);
  return {
    draft: ownDraft(draft, account),
    update: (changes) => stored.write({ ...ownDraft(stored.read(), account), ...changes }),
  };
}
