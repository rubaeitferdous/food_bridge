import assert from "node:assert/strict";
import test from "node:test";
import { escapeCsvCell } from "../src/lib/csv";

test("escapes CSV formulas and quotes content safely", () => {
  assert.equal(escapeCsvCell("=HYPERLINK(\"https://example.test\")"), "\"'=HYPERLINK(\"\"https://example.test\"\")\"");
  assert.equal(escapeCsvCell("+SUM(A1:A2)"), "\"'+SUM(A1:A2)\"");
  assert.equal(escapeCsvCell("Rice, lentils"), "\"Rice, lentils\"");
});
