import { SOURCES, STATUSES } from "./types";

type Search = Record<string, string | string[] | undefined>;

const ALLOWED: Record<string, (value: string) => string | null> = {
  status: (value) => (STATUSES.some((s) => s === value) ? value : null),
  source: (value) => (SOURCES.some((s) => s === value) ? value : null),
  paid: (value) => (value === "true" || value === "false" ? value : null),
  delivery_day_id: (value) => (/^[1-9]\d{0,8}$/.test(value) ? value : null),
  number: (value) => /^\s*(?:kf-?)?(\d{1,9})\s*$/i.exec(value)?.[1] ?? null,
};

/** Filters from the page address, without anything the API would refuse. */
export function orderQuery(search: Search): string {
  const query = new URLSearchParams();
  for (const [key, check] of Object.entries(ALLOWED)) {
    const value = search[key];
    const checked = typeof value === "string" ? check(value) : null;
    if (checked) query.set(key, checked);
  }
  return query.toString();
}
