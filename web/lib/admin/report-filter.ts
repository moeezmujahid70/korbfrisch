import { SOURCES, STATUSES } from "./types";

export const PERIODS = ["today", "week", "month"] as const;

const ALLOWED: Record<string, readonly string[]> = {
  by: ["delivery", "ordered"],
  status: STATUSES,
  source: SOURCES,
  paid: ["true", "false"],
};

function validDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^[1-8]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  // JavaScript turns 30 February into 2 March.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/** Filters from the page address, without anything the API would refuse. */
export function reportQuery(search: Record<string, string | string[] | undefined>): string {
  const query = new URLSearchParams();
  if (search.period === "custom") {
    const dates = [validDate(search.from), validDate(search.to)].filter((d) => d !== null).sort();
    if (dates.length > 0) {
      query.set("period", "custom");
      query.set("from", dates[0]);
      query.set("to", dates[dates.length - 1]);
    }
  } else if (PERIODS.some((period) => period === search.period)) {
    query.set("period", String(search.period));
  }
  for (const [key, values] of Object.entries(ALLOWED)) {
    const value = search[key];
    if (typeof value === "string" && values.includes(value)) query.set(key, value);
  }
  return query.toString();
}
