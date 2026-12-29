import assert from "node:assert/strict";
import test from "node:test";
import { findFaqMatch } from "../src/lib/help-faq";

test("FAQ matcher returns only a curated FoodBridge answer", () => {
  assert.equal(findFaqMatch("How do I claim food?")?.id, "claim-food");
  assert.equal(findFaqMatch("Can I claim expired food?")?.id, "expiry");
  assert.equal(findFaqMatch("Tell me about gardening")?.id ?? null, null);
});
