import { afterEach, expect, test, vi } from "vitest";
import { adminSend } from "./client";

const answer = (status: number, body?: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
afterEach(() => vi.unstubAllGlobals());

test("returns the data", async () => {
  answer(200, { id: 1 });
  expect(await adminSend("PATCH", "/orders/1/paid", { paid: true })).toEqual({
    ok: true,
    data: { id: 1 },
  });
  expect(fetch).toHaveBeenCalledWith(
    "/api/admin/orders/1/paid",
    expect.objectContaining({ method: "PATCH", body: '{"paid":true}' }),
  );
});

test("an empty answer is fine", async () => {
  answer(204);
  expect(await adminSend("POST", "/logout")).toEqual({ ok: true, data: undefined });
});

test("keeps the code and details of a refusal", async () => {
  answer(409, { detail: { code: "status_changed", status: "packed" } });
  expect(await adminSend("PATCH", "/x")).toEqual({
    ok: false,
    code: "status_changed",
    details: { code: "status_changed", status: "packed" },
  });
});

test("names the fields that were not accepted", async () => {
  answer(422, { detail: [{ loc: ["body", "options", 0, "price_cents"] }, { loc: ["body", "name_de"] }] });
  expect(await adminSend("PUT", "/x")).toEqual({
    ok: false,
    code: "invalid",
    details: { fields: ["options.0.price_cents", "name_de"] },
  });
});

test("a broken answer or no connection is a network problem", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
  expect(await adminSend("GET", "/x")).toMatchObject({ ok: false, code: "network" });
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError()));
  expect(await adminSend("GET", "/x")).toMatchObject({ ok: false, code: "network" });
});
