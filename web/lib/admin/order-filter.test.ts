import { expect, test } from "vitest";
import { orderQuery } from "./order-filter";

test("keeps known filters", () => {
  expect(
    orderQuery({ status: "new", source: "website", paid: "false", delivery_day_id: "3", number: "kf-1042" }),
  ).toBe("status=new&source=website&paid=false&delivery_day_id=3&number=1042");
});

test("drops everything the API would refuse", () => {
  expect(
    orderQuery({ status: "eaten", source: ["website", "x"], paid: "maybe", delivery_day_id: "-1", number: "Alex", name: "Alex" }),
  ).toBe("");
});
