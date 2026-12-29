import assert from "node:assert/strict";
import test from "node:test";
import { generatePickupCode, isPickupCodeValid } from "../src/lib/pickup-code";

test("generates six-digit pickup codes and validates only exact matches", () => {
  const code = generatePickupCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(isPickupCodeValid(code, code), true);
  assert.equal(isPickupCodeValid(code, "000000"), false);
});

test("rejects malformed or missing pickup codes", () => {
  assert.equal(isPickupCodeValid(undefined, "123456"), false);
  assert.equal(isPickupCodeValid("12345", "12345"), false);
  assert.equal(isPickupCodeValid("123456", "12345"), false);
});
