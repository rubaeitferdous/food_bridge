import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveDeliveredServings } from "../src/lib/delivery-rules";

describe("resolveDeliveredServings", () => {
  it("defaults to the listing's full servings when none are reported", () => {
    assert.deepEqual(resolveDeliveredServings(20, undefined), { ok: true, servings: 20 });
  });

  it("accepts a partial delivery", () => {
    assert.deepEqual(resolveDeliveredServings(20, 12), { ok: true, servings: 12 });
  });

  it("rejects reporting more servings than the listing offered", () => {
    const result = resolveDeliveredServings(20, 21);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /cannot exceed/);
  });

  it("rejects negative and non-integer servings", () => {
    for (const requested of [-1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = resolveDeliveredServings(20, requested);
      assert.equal(result.ok, false, `expected ${String(requested)} to be rejected`);
    }
  });
});
