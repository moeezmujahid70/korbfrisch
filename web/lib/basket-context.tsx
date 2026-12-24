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
import { createStored } from "./stored";

const EMPTY: Basket = {};
const stored = createStored("korbfrisch.basket", () => localStorage, parseBasket);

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
  const basket = useSyncExternalStore(stored.subscribe, stored.read, () => EMPTY);
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return {
    basket,
    ready,
    setQuantity: (optionId, quantity) => stored.write(setQuantity(stored.read(), optionId, quantity)),
    clear: () => stored.write(EMPTY),
  };
}

export function useBasketSummary(): BasketSummary {
  const catalogue = useCatalogue();
  const { basket } = useBasket();
  return useMemo(() => summarise(basket, catalogue), [basket, catalogue]);
}
