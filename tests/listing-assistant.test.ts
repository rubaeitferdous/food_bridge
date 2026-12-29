import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildFallbackDraft,
  buildListingEvidence,
  findMissingListingFields,
  redactFoodNotes,
} from "../src/lib/ai/tools/listing-rules";

describe("Donor Listing Assistant rules", () => {
  it("detects missing required fields deterministically", () => {
    const missing = findMissingListingFields({
      title: "Cooked rice",
      category: "Prepared meal",
      servings: 0,
      expiresAt: "",
      pickupDeadline: "",
      description: "",
    });
    assert.deepEqual(missing, ["servings", "expiry time", "pickup deadline", "food details"]);
  });

  it("redacts emails and phone numbers before sending food notes to AI", () => {
    const cleaned = redactFoodNotes(
      "Fresh lentils. Call +880 1711-000000 or email donor@example.test for gate access.",
    );
    assert.equal(cleaned.includes("donor@example.test"), false);
    assert.equal(cleaned.includes("1711-000000"), false);
    assert.ok(cleaned.includes("[redacted email]"));
    assert.ok(cleaned.includes("[redacted phone]"));
  });

  it("redacts named contacts, precise coordinates, and labeled addresses", () => {
    const cleaned = redactFoodNotes(
      "My name is Ruba Example. Pickup location: 12 Example Road. Coordinates 23.781234, 90.412345.",
    );
    assert.equal(cleaned.includes("Ruba Example"), false);
    assert.equal(cleaned.includes("12 Example Road"), false);
    assert.equal(cleaned.includes("23.781234"), false);
    assert.ok(cleaned.includes("[redacted name]"));
    assert.ok(cleaned.includes("[redacted address]"));
    assert.ok(cleaned.includes("[redacted coordinates]"));
  });

  it("builds opaque evidence keys strictly from food details with no PII", () => {
    const facts = buildListingEvidence({
      title: "Vegetable curry",
      category: "Prepared meal",
      servings: 25,
      expiresAt: "2026-12-28T15:00:00Z",
      description: "Contact me at test@foodbridge.test",
    });
    assert.ok(facts.every((f) => /^E\d+$/.test(f.id)));
    assert.equal(
      facts.some((f) => f.text.includes("test@foodbridge.test")),
      false,
    );
  });

  it("builds a fallback draft without inventing expiry, allergens, or conditions", () => {
    const draft = buildFallbackDraft({
      category: "Bakery",
      servings: 12,
    });
    assert.equal(draft.title, "Surplus bakery");
    assert.equal(draft.description, "12 servings available. Category: Bakery.");
    assert.equal("expiresAt" in draft, false);
    assert.equal("pickupDeadline" in draft, false);
  });
});
