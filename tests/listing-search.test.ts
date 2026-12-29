import assert from "node:assert/strict";
import test from "node:test";
import { matchesListingSearch, parseListingSearch } from "../src/lib/listing-search";

test("parses plain-language servings and nearby filters", () => {
  const filters = parseListingSearch("vegetarian food for 30 people near me");
  assert.equal(filters.minimumServings, 30);
  assert.equal(filters.nearby, true);
  assert.deepEqual(filters.terms, ["vegetarian"]);
});

test("understands Bangla numerals and nearby text", () => {
  const filters = parseListingSearch("সবজি খাবার ৩০ জনের কাছাকাছি");
  assert.equal(filters.minimumServings, 30);
  assert.equal(filters.nearby, true);
  assert.equal(filters.terms.includes("সবজি"), true);
});

test("applies parsed filters using ordinary listing fields", () => {
  const filters = parseListingSearch("vegetarian food for 30 people");
  assert.equal(matchesListingSearch({
    title: "Vegetarian rice",
    description: "Fresh food",
    category: "Prepared meal",
    servings: 35,
  }, filters), true);
  assert.equal(matchesListingSearch({
    title: "Vegetarian rice",
    description: "Fresh food",
    category: "Prepared meal",
    servings: 20,
  }, filters), false);
});
