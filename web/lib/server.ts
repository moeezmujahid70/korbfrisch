import "server-only";
import { cache } from "react";
import type { Catalogue, Order } from "./api";

async function get(path: string): Promise<Response> {
  const base = process.env.API_URL ?? "http://127.0.0.1:8000";
  return fetch(`${base}/api${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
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
