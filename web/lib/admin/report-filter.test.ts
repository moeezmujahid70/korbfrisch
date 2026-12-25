import { expect, test } from "vitest";
import { reportQuery } from "./report-filter";

test("keeps known filters", () => {
  expect(reportQuery({ period: "month", by: "ordered", status: "new", source: "website", paid: "true" })).toBe(
    "period=month&by=ordered&status=new&source=website&paid=true",
  );
  expect(reportQuery({ period: "custom", from: "2027-01-01", to: "2027-01-31" })).toBe(
    "period=custom&from=2027-01-01&to=2027-01-31",
  );
});

test("swapped dates are put in order and one date means one day", () => {
  expect(reportQuery({ period: "custom", from: "2027-01-31", to: "2027-01-01" })).toBe(
    "period=custom&from=2027-01-01&to=2027-01-31",
  );
  expect(reportQuery({ period: "custom", to: "2027-01-19" })).toBe(
    "period=custom&from=2027-01-19&to=2027-01-19",
  );
});

test("drops everything the API would refuse", () => {
  expect(reportQuery({ period: "year", by: "phone", status: "eaten", paid: "maybe", name: "Alex" })).toBe("");
  expect(reportQuery({ period: "custom", from: "2027-02-30", to: "soon" })).toBe("");
  expect(reportQuery({ period: "custom", from: "9999-12-31" })).toBe("");
  expect(reportQuery({ period: "week", from: "2027-01-01", to: "2027-01-02" })).toBe("period=week");
});
