"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useRouter } from "@/i18n/navigation";
import type { Account } from "./account";
import type { Catalogue } from "./api";
import { type Basket, type BasketSummary, parseBasket, setQuantity, summarise } from "./basket";
import { type Coupon, parseCoupon } from "./coupon";
import { createStored } from "./stored";

const EMPTY: Basket = {};
const stored = createStored("korbfrisch.basket", () => localStorage, parseBasket);

// Only option ids and quantities of the last order, no personal data.
const storedLast = createStored("korbfrisch.last", () => localStorage, parseBasket);

// The offer from a link, until it is used, removed or no longer valid.
const storedCoupon = createStored("korbfrisch.coupon", () => localStorage, parseCoupon);

const never = () => () => {};
const CatalogueContext = createContext<Catalogue | null>(null);
const AccountContext = createContext<Account | null>(null);

type ProviderProps = { catalogue: Catalogue; account: Account | null; children: ReactNode };

export function ShopProvider({ catalogue, account, children }: ProviderProps) {
  const router = useRouter();
  // Prices and deadlines may have changed while the page was in the background.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return (
    <CatalogueContext value={catalogue}>
      <AccountContext value={account}>{children}</AccountContext>
    </CatalogueContext>
  );
}

/** Null for guests. */
export const useAccount = () => useContext(AccountContext);

export function useCatalogue(): Catalogue {
  const catalogue = useContext(CatalogueContext);
  if (!catalogue) throw new Error("useCatalogue needs ShopProvider");
  return catalogue;
}

export function useBasket(): {
  basket: Basket;
  ready: boolean;
  setQuantity: (optionId: number, quantity: number) => void;
  /** What was in the last order from this phone. */
  last: Basket;
  replace: (basket: Basket) => void;
  /** Empties the basket after an order and remembers it for the next one. */
  complete: () => void;
  /** Leaves nothing for the next person at this device. */
  forget: () => void;
} {
  const basket = useSyncExternalStore(stored.subscribe, stored.read, () => EMPTY);
  const last = useSyncExternalStore(storedLast.subscribe, storedLast.read, () => EMPTY);
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return {
    basket,
    ready,
    setQuantity: (optionId, quantity) =>
      stored.write(setQuantity(stored.read(), optionId, quantity)),
    last,
    replace: stored.write,
    complete: () => {
      storedLast.write(stored.read());
      stored.write(EMPTY);
    },
    forget: () => {
      storedLast.write(EMPTY);
      stored.write(EMPTY);
      storedCoupon.write(null);
    },
  };
}

export function useCoupon(): {
  coupon: Coupon | null;
  setCoupon: (coupon: Coupon | null) => void;
} {
  const coupon = useSyncExternalStore(storedCoupon.subscribe, storedCoupon.read, () => null);
  return { coupon, setCoupon: storedCoupon.write };
}

export function useBasketSummary(): BasketSummary {
  const catalogue = useCatalogue();
  const { basket } = useBasket();
  const { coupon } = useCoupon();
  return useMemo(() => summarise(basket, catalogue, coupon), [basket, catalogue, coupon]);
}
