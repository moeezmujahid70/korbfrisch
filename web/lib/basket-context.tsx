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
import type { Catalogue } from "./api";
import { type Basket, type BasketSummary, parseBasket, setQuantity, summarise } from "./basket";

const KEY = "korbfrisch.basket";
const EMPTY: Basket = {};
const listeners = new Set<() => void>();
let current: Basket | undefined;

function read(): Basket {
  if (!current) {
    try {
      current = parseBasket(localStorage.getItem(KEY));
    } catch {
      current = EMPTY; // storage is blocked, so the basket lives until the page closes
    }
  }
  return current;
}

function write(basket: Basket) {
  current = basket;
  try {
    localStorage.setItem(KEY, JSON.stringify(basket));
  } catch {
    // see read()
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    current = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

const never = () => () => {};
const CatalogueContext = createContext<Catalogue | null>(null);

export function ShopProvider({ catalogue, children }: { catalogue: Catalogue; children: ReactNode }) {
  const router = useRouter();
  // Prices and deadlines may have changed while the page was in the background.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [router]);
  return <CatalogueContext value={catalogue}>{children}</CatalogueContext>;
}

export function useCatalogue(): Catalogue {
  const catalogue = useContext(CatalogueContext);
  if (!catalogue) throw new Error("useCatalogue needs ShopProvider");
  return catalogue;
}

export function useBasket(): {
  basket: Basket;
  ready: boolean;
  setQuantity: (optionId: number, quantity: number) => void;
  clear: () => void;
} {
  const basket = useSyncExternalStore(subscribe, read, () => EMPTY);
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return {
    basket,
    ready,
    setQuantity: (optionId, quantity) => write(setQuantity(read(), optionId, quantity)),
    clear: () => write(EMPTY),
  };
}

export function useBasketSummary(): BasketSummary {
  const catalogue = useCatalogue();
  const { basket } = useBasket();
  return useMemo(() => summarise(basket, catalogue), [basket, catalogue]);
}
