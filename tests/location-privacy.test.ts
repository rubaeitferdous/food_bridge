import assert from "node:assert/strict";
import test from "node:test";
import { approximateCoordinates } from "../src/lib/geo";

test("public map coordinates are rounded to an approximate area", () => {
  assert.deepEqual(approximateCoordinates(23.78046, 90.41327), {
    lat: 23.78,
    lng: 90.41,
  });
});
