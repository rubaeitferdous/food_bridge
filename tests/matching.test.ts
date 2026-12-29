import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canTransitionDeliveryStatus, matchCharitiesForListing } from "../src/lib/matching";

const NOW = new Date("2026-12-28T10:00:00.000Z");
const FUTURE_EXPIRY = new Date("2026-12-28T15:00:00.000Z");
const FUTURE_DEADLINE = new Date("2026-12-28T12:00:00.000Z");

describe("matchCharitiesForListing", () => {
  const baseListing = {
    id: "listing-1",
    status: "available",
    servings: 20,
    expiresAt: FUTURE_EXPIRY,
    pickupDeadline: FUTURE_DEADLINE,
    lat: 23.78,
    lng: 90.41,
  };

  it("excludes unverified, donor-type, too-small, and too-late charities and ranks by distance", () => {
    const matches = matchCharitiesForListing(
      baseListing,
      [
        {
          id: "unverified",
          name: "Pending Charity",
          type: "charity",
          verified: false,
          capacity: 100,
          lat: 23.78,
          lng: 90.41,
          pickupLeadMinutes: 10,
        },
        {
          id: "donor",
          name: "Donor Org",
          type: "donor",
          verified: true,
          capacity: 100,
          lat: 23.78,
          lng: 90.41,
          pickupLeadMinutes: 10,
        },
        {
          id: "too-small",
          name: "Small Charity",
          type: "charity",
          verified: true,
          capacity: 10,
          lat: 23.78,
          lng: 90.41,
          pickupLeadMinutes: 10,
        },
        {
          id: "too-late",
          name: "Slow Charity",
          type: "charity",
          verified: true,
          capacity: 50,
          lat: 23.78,
          lng: 90.41,
          pickupLeadMinutes: 180,
        },
        {
          id: "far",
          name: "Far Verified Charity",
          type: "charity",
          verified: true,
          capacity: 40,
          lat: 23.72,
          lng: 90.35,
          pickupLeadMinutes: 30,
        },
        {
          id: "near",
          name: "Near Verified Charity",
          type: "charity",
          verified: true,
          capacity: 30,
          lat: 23.775,
          lng: 90.405,
          pickupLeadMinutes: 30,
        },
      ],
      NOW,
    );

    assert.deepEqual(
      matches.map((m) => m.charityId),
      ["near", "far"],
    );
    assert.ok(matches[0]!.distanceKm < matches[1]!.distanceKm);
    assert.equal(matches[0]!.evidence.length, 3);
  });

  it("returns no matches for expired or non-available listings", () => {
    const charity = {
      id: "near",
      name: "Near Verified Charity",
      type: "charity" as const,
      verified: true,
      capacity: 50,
      lat: 23.78,
      lng: 90.41,
      pickupLeadMinutes: 15,
    };

    assert.deepEqual(
      matchCharitiesForListing(
        { ...baseListing, expiresAt: new Date("2026-12-28T09:00:00.000Z") },
        [charity],
        NOW,
      ),
      [],
    );

    assert.deepEqual(
      matchCharitiesForListing({ ...baseListing, status: "claimed" }, [charity], NOW),
      [],
    );
  });
});

describe("canTransitionDeliveryStatus", () => {
  it("allows only valid progress and failure transitions", () => {
    assert.equal(canTransitionDeliveryStatus("assigned", "picked_up"), true);
    assert.equal(canTransitionDeliveryStatus("picked_up", "delivered"), true);
    assert.equal(canTransitionDeliveryStatus("assigned", "failed"), true);
    assert.equal(canTransitionDeliveryStatus("picked_up", "failed"), true);
    assert.equal(canTransitionDeliveryStatus("assigned", "delivered"), false);
    assert.equal(canTransitionDeliveryStatus("delivered", "picked_up"), false);
    assert.equal(canTransitionDeliveryStatus("failed", "picked_up"), false);
    assert.equal(canTransitionDeliveryStatus("picked_up", "picked_up"), false);
  });
});
