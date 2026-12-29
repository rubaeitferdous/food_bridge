import assert from "node:assert/strict";
import test from "node:test";
import { generatePickupCode, isPickupCodeValid } from "../src/lib/pickup-code";

test("generates four-digit pickup codes and validates only exact matches", () => {
  const code = generatePickupCode();
  assert.match(code, /^\d{4}$/);
  assert.equal(isPickupCodeValid(code, code), true);
  assert.equal(isPickupCodeValid(code, "0000"), false);
});

test("rejects malformed or missing pickup codes", () => {
  assert.equal(isPickupCodeValid(undefined, "1234"), false);
  assert.equal(isPickupCodeValid("12345", "12345"), false);
  assert.equal(isPickupCodeValid("1234", "12345"), false);
});
