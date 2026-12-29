import assert from "node:assert/strict";
import test from "node:test";
import { formatDeliveryBrief, getDhakaDateKey, selectTodaysPickups } from "../src/lib/delivery-brief";

test("selects today in Dhaka and sorts pickups by deadline", () => {
  const now = new Date("2026-03-08T03:00:00.000Z");
  const pickups = selectTodaysPickups([
    { id: "later", title: "Rice", pickupDeadline: "2026-03-08T08:00:00.000Z", listingServings: 10, status: "assigned" },
    { id: "early", title: "Bread", pickupDeadline: "2026-03-08T04:00:00.000Z", listingServings: 8, status: "assigned" },
    { id: "tomorrow", title: "Curry", pickupDeadline: "2026-03-08T20:00:00.000Z", listingServings: 12, status: "assigned" },
    { id: "done", title: "Soup", pickupDeadline: "2026-03-08T05:00:00.000Z", listingServings: 5, status: "delivered" },
  ], now);

  assert.deepEqual(pickups.map((pickup) => pickup.id), ["early", "later"]);
  assert.match(formatDeliveryBrief(pickups), /2 pickups today/);
});

test("uses the Dhaka calendar date at UTC day boundaries", () => {
  assert.equal(getDhakaDateKey(new Date("2026-03-08T20:00:00.000Z")), "2026-03-09");
});
