import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateClaimEligibility } from "../src/lib/claim-rules";
import { calculateDistanceKm } from "../src/lib/geo";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const FUTURE = new Date("2026-12-28T14:00:00.000Z");
const PICKUP_FUTURE = new Date("2026-12-28T12:00:00.000Z");
const PAST = new Date("2026-12-28T09:00:00.000Z");
const charity = { type: "charity" as const, verified: true, capacity: 100, reservedServings: 0 };
const listing = {
  status: "available",
  servings: 10,
  expiresAt: FUTURE,
  pickupDeadline: PICKUP_FUTURE,
};

describe("evaluateClaimEligibility", () => {
  it("allows a verified charity with enough capacity to claim an available unexpired listing", () => {
    const result = evaluateClaimEligibility(
      { ...charity, capacity: 30 },
      { ...listing, servings: 20 },
      NOW,
    );
    assert.deepEqual(result, { eligible: true });
  });

  it("rejects accounts without a linked organization (403)", () => {
    const result = evaluateClaimEligibility(
      null,
      listing,
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects non-charity organizations (403)", () => {
    const result = evaluateClaimEligibility(
      { ...charity, type: "donor" },
      listing,
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects unverified charities (403)", () => {
    const result = evaluateClaimEligibility(
      { ...charity, verified: false },
      listing,
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects expired listings (409)", () => {
    const result = evaluateClaimEligibility(
      charity,
      { ...listing, expiresAt: PAST },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("rejects listings that are already claimed or not available (409)", () => {
    const result = evaluateClaimEligibility(
      charity,
      { ...listing, status: "claimed" },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("rejects listings that exceed charity capacity (409)", () => {
    const result = evaluateClaimEligibility(
      { ...charity, capacity: 20 },
      { ...listing, servings: 25 },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("rejects a listing whose pickup deadline has passed", () => {
    const result = evaluateClaimEligibility(
      charity,
      { ...listing, pickupDeadline: PAST },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("enforces remaining, not total, charity capacity", () => {
    const result = evaluateClaimEligibility(
      { ...charity, capacity: 30, reservedServings: 20 },
      { ...listing, servings: 15 },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });
});

describe("calculateDistanceKm", () => {
  it("computes 0 km for identical points and reasonable Dhaka distance", () => {
    assert.equal(calculateDistanceKm(23.78, 90.41, 23.78, 90.41), 0);
    const km = calculateDistanceKm(23.78, 90.41, 23.76, 90.39);
    assert.ok(km > 2 && km < 4, `Expected ~3 km, got ${km}`);
  });
});
