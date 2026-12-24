import { expect, test } from "vitest";
import { nextPath } from "./next-path";

test.each([
  ["/de/admin", "/de/admin"],
  ["/en/admin/orders?status=new", "/en/admin/orders?status=new"],
])("%s is a page to return to", (path, expected) => expect(nextPath(path, "en")).toBe(expected));

test.each([
  undefined,
  "",
  "//evil.com",
  "https://evil.com/de/admin",
  "/\\evil.com",
  "/en/shop",
  "/en/administrator",
  "/en/admin/login",
  "/en/admin/login?next=/en/admin/login",
  "/en/admin/../shop",
])("%s falls back to the start page", (path) => expect(nextPath(path, "de")).toBe("/de/admin"));
