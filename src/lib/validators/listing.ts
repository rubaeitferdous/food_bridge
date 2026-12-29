import { z } from "zod";

export const LISTING_CATEGORIES = [
  "Prepared meal",
  "Bakery",
  "Produce",
  "Packaged",
  "Other",
] as const;

export const LISTING_INTENTS = ["draft", "publish"] as const;
export type ListingIntent = (typeof LISTING_INTENTS)[number];

const dateInputSchema = z
  .string()
  .trim()
  .min(1, "Date and time is required.")
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()), "Enter a valid date and time.");

const rawListingSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters.").max(160, "Title must be 160 characters or fewer."),
  description: z.string().trim().max(1200, "Description must be 1200 characters or fewer.").optional().default(""),
  category: z
    .string()
    .trim()
    .min(2, "Choose a category.")
    .max(80, "Category must be 80 characters or fewer.")
    .refine(
      (value) => (LISTING_CATEGORIES as readonly string[]).includes(value),
      "Choose a valid category.",
    ),
  servings: z.coerce
    .number()
    .finite("Servings must be a valid number.")
    .int("Servings must be a whole number.")
    .min(1, "Servings must be greater than zero.")
    .max(10000, "Servings cannot exceed 10,000."),
  expiresAt: dateInputSchema,
  pickupDeadline: dateInputSchema,
  lat: z.coerce.number().finite().min(-90, "Latitude must be between -90 and 90.").max(90).default(23.78),
  lng: z.coerce.number().finite().min(-180, "Longitude must be between -180 and 180.").max(180).default(90.41),
  intent: z.enum(LISTING_INTENTS).default("draft"),
});

export type ValidatedListingInput = {
  title: string;
  description: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  lat: number;
  lng: number;
  status: "draft" | "available";
};

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; fieldErrors: Record<string, string[]> };

export function validateListingPayload(
  input: unknown,
  now: Date = new Date(),
): ValidationResult<ValidatedListingInput> {
  const parsed = rawListingSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Please check the listing details.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  const fieldErrors: Record<string, string[]> = {};

  if (data.pickupDeadline.getTime() > data.expiresAt.getTime()) {
    fieldErrors.pickupDeadline = ["Pickup deadline cannot be later than expiry time."];
  }

  if (data.intent === "publish" && data.expiresAt.getTime() <= now.getTime()) {
    fieldErrors.expiresAt = ["Expiry time must be in the future to publish a listing."];
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMessage = Object.values(fieldErrors)[0]?.[0] ?? "Invalid listing dates.";
    return { success: false, error: firstMessage, fieldErrors };
  }

  return {
    success: true,
    data: {
      title: data.title,
      description: data.description,
      category: data.category,
      servings: data.servings,
      expiresAt: data.expiresAt,
      pickupDeadline: data.pickupDeadline,
      lat: data.lat,
      lng: data.lng,
      status: data.intent === "publish" ? "available" : "draft",
    },
  };
}
