import type { Evidence } from "@/lib/ai/agent";

export type ListingDraftInput = {
  title?: string;
  category?: string;
  servings?: number | null;
  expiresAt?: string;
  pickupDeadline?: string;
  description?: string;
  language?: "en" | "bn";
};

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+?\d[\d\s\-()]{6,}\d)/g;
const COORDINATE_PATTERN = /-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}/g;
const ADDRESS_PATTERN = /\b(?:address|pickup location|located at|meet at)\s*[:,-]?\s*[^.!?\n]+/gi;
const NAME_INTRO_PATTERN = /\b(?:my name is|i am|i'm|contact|ask for|donor is)\s+[\p{L}'-]+(?:\s+[\p{L}'-]+){0,2}/giu;
const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

function toBanglaDigits(value: number): string {
  return String(value).replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)]);
}

/**
 * Strips common contact details (emails and phone numbers) before passing
 * free-text food notes to an external LLM provider.
 */
export function redactFoodNotes(text: string): string {
  return text
    .replace(EMAIL_PATTERN, "[redacted email]")
    .replace(PHONE_PATTERN, "[redacted phone]")
    .replace(COORDINATE_PATTERN, "[redacted coordinates]")
    .replace(ADDRESS_PATTERN, "[redacted address]")
    .replace(NAME_INTRO_PATTERN, "[redacted name]")
    .trim()
    .slice(0, 600);
}

/**
 * Deterministic check for required listing fields.
 * AI never invents or fills these in.
 */
export function findMissingListingFields(input: ListingDraftInput): string[] {
  const missing: string[] = [];
  if (!input.title?.trim()) missing.push("food name");
  if (!input.category?.trim()) missing.push("category");
  if (typeof input.servings !== "number" || !Number.isFinite(input.servings) || input.servings < 1) {
    missing.push("servings");
  }
  if (!input.expiresAt?.trim()) missing.push("expiry time");
  if (!input.pickupDeadline?.trim()) missing.push("pickup deadline");
  if (!input.description?.trim()) missing.push("food details");
  return missing;
}

/**
 * Builds opaque, PII-free evidence facts strictly from donor-provided food details.
 */
export function buildListingEvidence(input: ListingDraftInput): Evidence[] {
  const facts: Evidence[] = [];
  let index = 1;

  if (input.title?.trim()) {
    facts.push({ id: `E${index++}`, text: `Food name: ${redactFoodNotes(input.title)}` });
  }
  if (input.category?.trim()) {
    facts.push({ id: `E${index++}`, text: `Category: ${input.category.trim().slice(0, 80)}` });
  }
  if (typeof input.servings === "number" && Number.isFinite(input.servings) && input.servings >= 1) {
    facts.push({ id: `E${index++}`, text: `Servings available: ${Math.floor(input.servings)}` });
  }
  if (input.description?.trim()) {
    facts.push({ id: `E${index++}`, text: `Donor notes: ${redactFoodNotes(input.description)}` });
  }

  return facts;
}

/**
 * Deterministic fallback draft using only given food facts.
 * Never invents expiry times, ingredients, allergens, or storage conditions.
 */
export function buildFallbackDraft(input: ListingDraftInput): {
  title: string;
  description: string;
} {
  if (input.language === "bn") {
    const baseTitle = input.title?.trim()
      ? redactFoodNotes(input.title).slice(0, 120)
      : "উদ্বৃত্ত খাবারের তালিকা";
    const parts: string[] = [];
    if (typeof input.servings === "number" && Number.isFinite(input.servings) && input.servings >= 1) {
      parts.push(`${toBanglaDigits(Math.floor(input.servings))} জনের পরিবেশন উপলভ্য।`);
    }
    if (input.category?.trim()) parts.push(`ক্যাটাগরি: ${input.category.trim()}.`);
    if (input.description?.trim()) parts.push(redactFoodNotes(input.description));
    return {
      title: baseTitle,
      description: parts.join(" ") || "প্রকাশের আগে খাবারের বিস্তারিত যোগ করুন।",
    };
  }

  const baseTitle = input.title?.trim()
    ? redactFoodNotes(input.title).slice(0, 120)
    : input.category?.trim()
      ? `Surplus ${input.category.trim().toLowerCase()}`
      : "Surplus food listing";

  const parts: string[] = [];
  if (typeof input.servings === "number" && Number.isFinite(input.servings) && input.servings >= 1) {
    parts.push(`${Math.floor(input.servings)} servings available.`);
  }
  if (input.category?.trim()) {
    parts.push(`Category: ${input.category.trim()}.`);
  }
  if (input.description?.trim()) {
    parts.push(redactFoodNotes(input.description));
  }

  return {
    title: baseTitle,
    description:
      parts.join(" ") ||
      "Add food details, storage condition, and known allergens before publishing.",
  };
}
