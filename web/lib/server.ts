import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Account, AccountOrder } from "./account";
import type { Catalogue, LegalKind, LegalText, Order } from "./api";

async function get(path: string, headers: HeadersInit = {}): Promise<Response> {
  const base = process.env.API_URL ?? "http://127.0.0.1:8000";
  return fetch(`${base}/api${path}`, {
    cache: "no-store",
    headers,
    signal: AbortSignal.timeout(8000),
  });
}

export const getCatalogue = cache(async (): Promise<Catalogue> => {
  const response = await get("/catalogue");
  if (!response.ok) throw new Error(`Catalogue request failed: ${response.status}`);
  return response.json();
});

export const getOrder = cache(async (code: string): Promise<Order | null> => {
  const response = await get(`/orders/${encodeURIComponent(code)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Order request failed: ${response.status}`);
  return response.json();
});

export const getLegalText = cache(async (kind: LegalKind): Promise<LegalText | null> => {
  const response = await get(`/legal/${kind}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Legal request failed: ${response.status}`);
  return response.json();
});

/** Null for guests. */
async function getAsCustomer<T>(path: string): Promise<T | null> {
  const token = (await cookies()).get("kf_customer")?.value;
  if (!token) return null;
  const response = await get(path, { Cookie: `kf_customer=${token}` });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Account request failed: ${response.status}`);
  return response.json();
}

export const getAccount = cache(() => getAsCustomer<Account>("/account"));
export const getAccountOrders = () => getAsCustomer<AccountOrder[]>("/account/orders");
