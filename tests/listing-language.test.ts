import assert from "node:assert/strict";
import test from "node:test";
import { buildFallbackDraft } from "../src/lib/ai/tools/listing-rules";

test("builds a Bangla fallback draft without inventing listing facts", () => {
  const draft = buildFallbackDraft({
    category: "Prepared meal",
    servings: 30,
    description: "ভাত ও ডাল",
    language: "bn",
  });
  assert.equal(draft.title, "উদ্বৃত্ত খাবারের তালিকা");
  assert.match(draft.description, /৩০ জনের/);
  assert.match(draft.description, /ভাত ও ডাল/);
  assert.doesNotMatch(draft.description, /মেয়াদ|expiry/i);
});
