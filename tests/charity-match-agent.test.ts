import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { anonymizeTopMatches, restoreCharityNames } from "../src/lib/ai/tools/charity-match";
import { matchCharitiesForListing } from "../src/lib/matching";

const NOW = new Date("2026-12-28T10:00:00.000Z");

describe("Verified Charity Match agent helpers", () => {
  it("caps to top 3, anonymizes names in evidence, and restores them on the server", () => {
    const matches = matchCharitiesForListing(
      {
        id: "l1",
        status: "available",
        servings: 20,
        expiresAt: new Date("2026-12-28T16:00:00.000Z"),
        pickupDeadline: new Date("2026-12-28T13:00:00.000Z"),
        lat: 23.78,
        lng: 90.41,
      },
      [
        { id: "c0", name: "Unverified Org", type: "charity", verified: false, capacity: 100, lat: 23.78, lng: 90.41, pickupLeadMinutes: 10 },
        { id: "c1", name: "Alpha Shelter", type: "charity", verified: true, capacity: 40, lat: 23.781, lng: 90.41, pickupLeadMinutes: 15 },
        { id: "c2", name: "Beta Kitchen", type: "charity", verified: true, capacity: 35, lat: 23.775, lng: 90.405, pickupLeadMinutes: 20 },
        { id: "c3", name: "Gamma Table", type: "charity", verified: true, capacity: 50, lat: 23.76, lng: 90.39, pickupLeadMinutes: 25 },
        { id: "c4", name: "Delta Hub", type: "charity", verified: true, capacity: 60, lat: 23.72, lng: 90.35, pickupLeadMinutes: 30 },
      ],
      NOW,
    );

    const bundle = anonymizeTopMatches(matches, 3);
    assert.equal(bundle.topMatches.length, 3);
    assert.deepEqual(
      bundle.evidence.map((e) => e.id),
      ["E1", "E2", "E3"],
    );

    // Unverified org and real names must never appear in evidence sent to AI.
    for (const item of bundle.evidence) {
      assert.equal(item.text.includes("Unverified Org"), false);
      assert.equal(item.text.includes("Alpha Shelter"), false);
      assert.equal(item.text.includes("Beta Kitchen"), false);
      assert.equal(item.text.includes("Gamma Table"), false);
    }

    const restored = restoreCharityNames(
      "Charity A is closest, followed by Charity B.",
      bundle.labelMap,
    );
    assert.equal(restored, "Alpha Shelter is closest, followed by Beta Kitchen.");
  });
});
