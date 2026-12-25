import { expect, test } from "vitest";
import { openPoints, parseLegalText } from "./legal-text";

test("headings, paragraphs and lists", () => {
  expect(parseLegalText("Intro\nsecond line\n\n## Rights\nText\n- one\n- two\n\n\nEnd\r\n")).toEqual([
    { kind: "text", lines: ["Intro", "second line"] },
    { kind: "heading", lines: ["Rights"] },
    { kind: "text", lines: ["Text"] },
    { kind: "list", lines: ["one", "two"] },
    { kind: "text", lines: ["End"] },
  ]);
  expect(parseLegalText(" \n")).toEqual([]);
});

test("counts what is still open", () => {
  expect(openPoints("Name: [[name]]\n[[a long\nnote]]")).toBe(2);
  expect(openPoints("[normal] text")).toBe(0);
});
