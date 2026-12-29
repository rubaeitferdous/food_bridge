export type DeliveredServingsResult =
  | { ok: true; servings: number }
  | { ok: false; error: string };

/**
 * Resolves the number of servings a volunteer reports as delivered.
 * Defaults to the listing's full serving count and never allows reporting more
 * servings than were listed (which would inflate the public impact totals).
 */
export function resolveDeliveredServings(
  listingServings: number,
  requested: number | undefined,
): DeliveredServingsResult {
  const candidate = requested ?? listingServings;
  if (!Number.isFinite(candidate) || !Number.isInteger(candidate) || candidate < 0) {
    return { ok: false, error: "Delivered servings must be a non-negative integer." };
  }
  if (!Number.isFinite(listingServings) || listingServings < 0) {
    return { ok: false, error: "Listing servings are unavailable." };
  }
  if (candidate > listingServings) {
    return {
      ok: false,
      error: `Delivered servings cannot exceed the listing's ${listingServings} servings.`,
    };
  }
  return { ok: true, servings: candidate };
}
