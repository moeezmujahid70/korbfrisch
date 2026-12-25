import { afterEach, expect, test, vi } from "vitest";
import type { OrderRequest } from "./api";
import { submitOrder } from "./submit-order";

const request = { client_token: "t" } as OrderRequest;
const answer = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

afterEach(() => vi.unstubAllGlobals());

test.each([200, 201])("status %i returns the order", async (status) => {
  answer(status, { number: "KF-1001" });
  expect(await submitOrder(request)).toEqual({ ok: true, order: { number: "KF-1001" } });
});

test.each(["delivery_closed", "unavailable", "below_minimum", "price_changed"])(
  "refusal %s",
  async (code) => {
    answer(409, { detail: { code, option_ids: [3], total_cents: 3776 } });
    expect(await submitOrder(request)).toEqual({
      ok: false,
      code,
      optionIds: [3],
      totalCents: 3776,
    });
  },
);

test("a refused coupon says why", async () => {
  answer(409, { detail: { code: "coupon", reason: "used_up", total_cents: 3676 } });
  expect(await submitOrder(request)).toMatchObject({
    ok: false,
    code: "coupon",
    reason: "used_up",
  });
});

test("rejected details name the fields", async () => {
  answer(422, { detail: [{ loc: ["body", "phone"] }, { loc: ["body", "items", 0, "quantity"] }] });
  expect(await submitOrder(request)).toEqual({
    ok: false,
    code: "invalid",
    fields: ["phone", "items"],
  });
});

test("spam check and rate limit", async () => {
  answer(400, { detail: { code: "invalid" } });
  expect(await submitOrder(request)).toMatchObject({ ok: false, code: "invalid" });
  answer(429, { detail: { code: "too_many" } });
  expect(await submitOrder(request)).toEqual({ ok: false, code: "too_many" });
});

test("server errors and lost connections count as network problems", async () => {
  answer(500, {});
  expect(await submitOrder(request)).toEqual({ ok: false, code: "network" });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  expect(await submitOrder(request)).toEqual({ ok: false, code: "network" });
});
