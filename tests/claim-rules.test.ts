import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateClaimEligibility } from "../src/lib/claim-rules";
import { calculateDistanceKm } from "../src/lib/geo";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const FUTURE = new Date("2026-12-28T14:00:00.000Z");
const PAST = new Date("2026-12-28T09:00:00.000Z");

describe("evaluateClaimEligibility", () => {
  it("allows a verified charity with enough capacity to claim an available unexpired listing", () => {
    const result = evaluateClaimEligibility(
      { type: "charity", verified: true, capacity: 30 },
      { status: "available", servings: 20, expiresAt: FUTURE },
      NOW,
    );
    assert.deepEqual(result, { eligible: true });
  });

  it("rejects accounts without a linked organization (403)", () => {
    const result = evaluateClaimEligibility(
      null,
      { status: "available", servings: 10, expiresAt: FUTURE },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects non-charity organizations (403)", () => {
    const result = evaluateClaimEligibility(
      { type: "donor", verified: true, capacity: 100 },
      { status: "available", servings: 10, expiresAt: FUTURE },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects unverified charities (403)", () => {
    const result = evaluateClaimEligibility(
      { type: "charity", verified: false, capacity: 100 },
      { status: "available", servings: 10, expiresAt: FUTURE },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 403);
  });

  it("rejects expired listings (409)", () => {
    const result = evaluateClaimEligibility(
      { type: "charity", verified: true, capacity: 100 },
      { status: "available", servings: 10, expiresAt: PAST },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("rejects listings that are already claimed or not available (409)", () => {
    const result = evaluateClaimEligibility(
      { type: "charity", verified: true, capacity: 100 },
      { status: "claimed", servings: 10, expiresAt: FUTURE },
      NOW,
    );
    assert.equal(result.eligible, false);
    if (!result.eligible) assert.equal(result.status, 409);
  });

  it("rejects listings that exceed charity capacity (409)", () => {
    const result = evaluateClaimEligibility(
      { type: "charity", verified: true, capacity: 20 },
      { status: "available", servings: 25, expiresAt: FUTURE },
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
