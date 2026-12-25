import type { Order, OrderRequest } from "./api";
import { type CouponReason, couponReason } from "./coupon";

const REFUSALS = [
  "delivery_closed",
  "unavailable",
  "below_minimum",
  "price_changed",
  "coupon",
] as const;

export type SubmitError = (typeof REFUSALS)[number] | "too_many" | "invalid" | "network";

export type SubmitResult =
  | { ok: true; order: Order }
  | {
      ok: false;
      code: SubmitError;
      optionIds?: number[];
      totalCents?: number;
      /** Why the coupon does not work. */
      reason?: CouponReason;
      fields?: string[];
    };

export async function submitOrder(request: OrderRequest): Promise<SubmitResult> {
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(20_000),
    });
    const body = await response.json();
    if (response.ok) return { ok: true, order: body };
    if (response.status === 429) return { ok: false, code: "too_many" };
    if (response.status === 422) {
      const problems: { loc: (string | number)[] }[] = body.detail;
      return { ok: false, code: "invalid", fields: problems.map((p) => String(p.loc[1])) };
    }
    if (response.status === 400) return { ok: false, code: "invalid" };
    const code = REFUSALS.find((c) => c === body.detail?.code);
    if (response.status === 409 && code) {
      return {
        ok: false,
        code,
        optionIds: body.detail.option_ids,
        totalCents: body.detail.total_cents,
        ...(code === "coupon" && { reason: couponReason(body.detail.reason) }),
      };
    }
  } catch {
    // no connection, a timeout, or an answer that is not JSON
  }
  return { ok: false, code: "network" };
}
