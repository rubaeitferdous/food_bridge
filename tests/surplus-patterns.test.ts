import assert from "node:assert/strict";
import test from "node:test";
import { analyzeSurplusPattern } from "../src/lib/surplus-patterns";

test("suggests the most common posting weekday in Dhaka time and ignores drafts", () => {
  const pattern = analyzeSurplusPattern([
    { createdAt: "2026-03-08T03:00:00.000Z", status: "available" },
    { createdAt: "2026-03-15T03:00:00.000Z", status: "delivered" },
    { createdAt: "2026-03-22T03:00:00.000Z", status: "claimed" },
    { createdAt: "2026-03-29T03:00:00.000Z", status: "draft" },
  ]);
  assert.equal(pattern.mostCommonDay, "Sunday");
  assert.equal(pattern.count, 3);
  assert.equal(pattern.totalListings, 3);
});

test("returns no pattern for invalid timestamps", () => {
  assert.deepEqual(analyzeSurplusPattern([{ createdAt: "invalid", status: "available" }]), {
    totalListings: 0,
    mostCommonDay: null,
    count: 0,
  });
});
