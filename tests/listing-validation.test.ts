import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dhakaDateTimeLocalToIso, toDhakaDateTimeLocal } from "../src/lib/format-date";
import { validateListingPayload } from "../src/lib/validators/listing";

const NOW = new Date("2026-12-28T10:00:00.000Z");

describe("validateListingPayload", () => {
  it("accepts a valid publish payload and sets status to available", () => {
    const result = validateListingPayload(
      {
        title: "Cooked rice and lentils",
        description: "Packed in clean steel containers.",
        category: "Prepared meal",
        servings: 20,
        expiresAt: "2026-12-28T15:00:00.000Z",
        pickupDeadline: "2026-12-28T14:00:00.000Z",
        area: "Dhanmondi",
        address: "House 4, Road 7",
        lat: 23.78,
        lng: 90.41,
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.status, "available");
      assert.equal(result.data.servings, 20);
      assert.equal(result.data.expiresAt.toISOString(), "2026-12-28T15:00:00.000Z");
    }
  });

  it("accepts a valid draft payload and sets status to draft", () => {
    const result = validateListingPayload(
      {
        title: "Bread and buns",
        category: "Bakery",
        servings: 15,
        expiresAt: "2026-12-28T12:00:00.000Z",
        pickupDeadline: "2026-12-28T11:30:00.000Z",
        intent: "draft",
      },
      NOW,
    );

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.status, "draft");
    }
  });

  it("allows saving a completely incomplete draft", () => {
    const result = validateListingPayload({ intent: "draft" }, NOW);
    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.status, "draft");
      assert.equal(result.data.title, undefined);
      assert.equal(result.data.expiresAt, undefined);
      assert.equal(result.data.servings, undefined);
    }
  });

  it("rejects publishing a listing without an expiry", () => {
    const result = validateListingPayload(
      {
        title: "Vegetable curry",
        category: "Prepared meal",
        servings: 10,
        expiresAt: "",
        pickupDeadline: "2026-12-28T12:00:00.000Z",
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.fieldErrors.expiresAt?.length);
    }
  });

  it("rejects publishing a listing with expiry in the past", () => {
    const result = validateListingPayload(
      {
        title: "Old bread",
        category: "Bakery",
        servings: 10,
        expiresAt: "2026-12-28T09:00:00.000Z",
        pickupDeadline: "2026-12-28T08:00:00.000Z",
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.fieldErrors.expiresAt?.[0]?.includes("future"));
    }
  });

  it("requires a future pickup deadline and an exact pickup location", () => {
    const result = validateListingPayload(
      {
        title: "Meal box",
        category: "Prepared meal",
        servings: 10,
        expiresAt: "2026-12-28T15:00:00.000Z",
        pickupDeadline: "2026-12-28T09:00:00.000Z",
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.fieldErrors.pickupDeadline?.[0]?.includes("future"));
      assert.ok(result.fieldErrors.area?.length);
      assert.ok(result.fieldErrors.address?.length);
    }
  });

  it("rejects zero, negative, and non-integer servings", () => {
    for (const servings of [0, -5, 2.5]) {
      const result = validateListingPayload(
        {
          title: "Meal box",
          category: "Prepared meal",
          servings,
          expiresAt: "2026-12-28T15:00:00.000Z",
          pickupDeadline: "2026-12-28T14:00:00.000Z",
          intent: "publish",
        },
        NOW,
      );
      assert.equal(result.success, false);
      if (!result.success) {
        assert.ok(result.fieldErrors.servings?.length);
      }
    }
  });

  it("rejects pickup deadline later than expiry", () => {
    const result = validateListingPayload(
      {
        title: "Mixed fruit",
        category: "Produce",
        servings: 12,
        expiresAt: "2026-12-28T14:00:00.000Z",
        pickupDeadline: "2026-12-28T15:00:00.000Z",
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.fieldErrors.pickupDeadline?.[0]?.includes("expiry"));
    }
  });

  it("ignores untrusted ownership and status fields in input", () => {
    const result = validateListingPayload(
      {
        title: "Fresh dal",
        category: "Prepared meal",
        servings: 8,
        expiresAt: "2026-12-28T16:00:00.000Z",
        pickupDeadline: "2026-12-28T15:00:00.000Z",
        intent: "draft",
        status: "claimed",
        donorId: "000000000000000000000001",
        claimedBy: "000000000000000000000002",
      },
      NOW,
    );

    assert.equal(result.success, true);
    if (result.success) {
      assert.equal(result.data.status, "draft");
      assert.equal("donorId" in result.data, false);
      assert.equal("claimedBy" in result.data, false);
    }
  });

  it("rejects categories outside the supported list", () => {
    const result = validateListingPayload(
      {
        title: "Mystery box",
        category: "Unknown category",
        servings: 4,
        expiresAt: "2026-12-28T16:00:00.000Z",
        pickupDeadline: "2026-12-28T15:00:00.000Z",
        intent: "publish",
      },
      NOW,
    );

    assert.equal(result.success, false);
    if (!result.success) {
      assert.ok(result.fieldErrors.category?.length);
    }
  });
});

describe("Asia/Dhaka date helpers", () => {
  it("converts UTC to Dhaka datetime-local and back to UTC accurately", () => {
    const utcIso = "2026-12-28T11:00:00.000Z";
    const localDhaka = toDhakaDateTimeLocal(utcIso);
    assert.equal(localDhaka, "2026-12-28T17:00");
    assert.equal(dhakaDateTimeLocalToIso(localDhaka), utcIso);
  });

  it("accepts datetime-local values that include seconds", () => {
    assert.equal(
      dhakaDateTimeLocalToIso("2026-12-28T17:00:30"),
      "2026-12-28T11:00:30.000Z",
    );
  });

  it("leaves values that already carry an offset or Z untouched", () => {
    assert.equal(
      dhakaDateTimeLocalToIso("2026-12-28T11:00:00.000Z"),
      "2026-12-28T11:00:00.000Z",
    );
    assert.equal(
      dhakaDateTimeLocalToIso("2026-12-28T17:00:30+06:00"),
      "2026-12-28T11:00:30.000Z",
    );
  });
});
