export type ListingSearchFilters = {
  terms: string[];
  minimumServings: number | null;
  nearby: boolean;
};

const STOP_WORDS = new Set([
  "a",
  "an",
  "food",
  "for",
  "me",
  "near",
  "people",
  "person",
  "serving",
  "servings",
  "the",
  "খাবার",
  "খাদ্য",
]);

function normalizeDigits(value: string): string {
  return value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
}

export function parseListingSearch(input: string): ListingSearchFilters {
  const normalized = normalizeDigits(input).toLocaleLowerCase();
  const servingsMatch = normalized.match(/(?:for\s*)?(\d+)\s*(?:people|person|servings?|জন(?:ের)?)/);
  const minimumServings = servingsMatch ? Number(servingsMatch[1]) : null;
  const nearby = /\bnear\s+me\b|\bnearby\b|কাছাকাছি|নিকটে/.test(normalized);
  const terms = normalized
    .replace(/(?:for\s*)?\d+\s*(?:people|person|servings?|জন(?:ের)?)/g, " ")
    .replace(/\bnear\s+me\b|\bnearby\b|কাছাকাছি|নিকটে/g, " ")
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ")
    .split(/\s+/)
    .filter((term) => term && !STOP_WORDS.has(term));

  return {
    terms: [...new Set(terms)],
    minimumServings:
      minimumServings !== null && Number.isSafeInteger(minimumServings) && minimumServings > 0
        ? minimumServings
        : null,
    nearby,
  };
}

export function matchesListingSearch<T extends {
  title: string;
  description: string;
  category: string;
  servings: number;
}>(listing: T, filters: ListingSearchFilters): boolean {
  if (filters.minimumServings !== null && listing.servings < filters.minimumServings) {
    return false;
  }
  const searchable = `${listing.title} ${listing.description} ${listing.category}`.toLocaleLowerCase();
  return filters.terms.every((term) => searchable.includes(term));
}
