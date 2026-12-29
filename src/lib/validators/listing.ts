import { z } from "zod";

export const LISTING_CATEGORIES = [
  "Prepared meal",
  "Bakery",
  "Produce",
  "Packaged",
  "Other",
] as const;

export const LISTING_INTENTS = ["draft", "publish", "cancel"] as const;
export type ListingIntent = (typeof LISTING_INTENTS)[number];

const dateInputSchema = z
  .string()
  .trim()
  .min(1, "Date and time is required.")
  .transform((value) => new Date(value))
  .refine((date) => !Number.isNaN(date.getTime()), "Enter a valid date and time.");

const optionalDateInputSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  dateInputSchema.optional(),
);
const optionalServingsSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.number()
    .finite("Servings must be a valid number.")
    .int("Servings must be a whole number.")
    .min(1, "Servings must be greater than zero.")
    .max(10000, "Servings cannot exceed 10,000.")
    .optional(),
);
const optionalLatitudeSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.number().finite().min(-90, "Latitude must be between -90 and 90.").max(90).optional(),
);
const optionalLongitudeSchema = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.coerce.number().finite().min(-180, "Longitude must be between -180 and 180.").max(180).optional(),
);

const rawListingSchema = z.object({
  title: z.string().trim().max(160, "Title must be 160 characters or fewer.").optional().default(""),
  description: z.string().trim().max(1200, "Description must be 1200 characters or fewer.").optional().default(""),
  category: z
    .string()
    .trim()
    .max(80, "Category must be 80 characters or fewer.")
    .refine(
      (value) => !value || (LISTING_CATEGORIES as readonly string[]).includes(value),
      "Choose a valid category.",
    )
    .optional()
    .default(""),
  servings: optionalServingsSchema,
  expiresAt: optionalDateInputSchema,
  pickupDeadline: optionalDateInputSchema,
  area: z.string().trim().max(120, "Pickup area must be 120 characters or fewer.").optional().default(""),
  address: z.string().trim().max(500, "Pickup address must be 500 characters or fewer.").optional().default(""),
  lat: optionalLatitudeSchema,
  lng: optionalLongitudeSchema,
  intent: z.enum(LISTING_INTENTS).default("draft"),
});

function hasPublishFields(
  data: z.infer<typeof rawListingSchema>,
): data is z.infer<typeof rawListingSchema> & {
  title: string;
  category: string;
  servings: number;
  expiresAt: Date;
  pickupDeadline: Date;
  area: string;
  address: string;
  lat: number;
  lng: number;
} {
  return Boolean(
    data.title &&
    data.category &&
    data.servings &&
    data.expiresAt &&
    data.pickupDeadline &&
    data.area &&
    data.address &&
    data.lat !== undefined &&
    data.lng !== undefined,
  );
}

type ValidatedListingBase = {
  title?: string;
  description: string;
  category?: string;
  servings?: number;
  expiresAt?: Date;
  pickupDeadline?: Date;
  area: string;
  address: string;
  lat?: number;
  lng?: number;
};
export type ValidatedListingInput =
  | (ValidatedListingBase & { status: "draft" })
  | (ValidatedListingBase & { status: "cancelled" })
  | (ValidatedListingBase & {
      status: "available";
      title: string;
      category: string;
      servings: number;
      expiresAt: Date;
      pickupDeadline: Date;
      area: string;
      address: string;
      lat: number;
      lng: number;
    });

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

  if (data.pickupDeadline && data.expiresAt && data.pickupDeadline.getTime() > data.expiresAt.getTime()) {
    fieldErrors.pickupDeadline = ["Pickup deadline cannot be later than expiry time."];
  }

  if (data.intent === "publish") {
    if (data.title.length < 2) fieldErrors.title = ["Title must be at least 2 characters."];
    if (!data.category) fieldErrors.category = ["Choose a category."];
    if (!data.servings) fieldErrors.servings = ["Servings must be greater than zero."];
    if (!data.expiresAt) fieldErrors.expiresAt = ["Expiry date and time is required."];
    if (!data.pickupDeadline) fieldErrors.pickupDeadline = ["Pickup deadline is required."];
    if (data.expiresAt && data.expiresAt.getTime() <= now.getTime()) {
      fieldErrors.expiresAt = ["Expiry time must be in the future to publish a listing."];
    }
    if (data.pickupDeadline && data.pickupDeadline.getTime() <= now.getTime()) {
      fieldErrors.pickupDeadline = ["Pickup deadline must be in the future to publish a listing."];
    }
    if (!data.area) fieldErrors.area = ["Pickup area is required to publish a listing."];
    if (!data.address) fieldErrors.address = ["Exact pickup address is required to publish a listing."];
    if (data.lat === undefined) fieldErrors.lat = ["Pickup latitude is required to publish a listing."];
    if (data.lng === undefined) fieldErrors.lng = ["Pickup longitude is required to publish a listing."];
  }

  if (data.intent === "cancel") {
    return {
      success: true,
      data: {
        status: "cancelled",
        title: data.title || undefined,
        description: data.description,
        category: data.category || undefined,
        servings: data.servings,
        expiresAt: data.expiresAt,
        pickupDeadline: data.pickupDeadline,
        area: data.area ?? "",
        address: data.address ?? "",
        lat: data.lat,
        lng: data.lng,
      },
    };
  }

  if (Object.keys(fieldErrors).length > 0) {
    const firstMessage = Object.values(fieldErrors)[0]?.[0] ?? "Invalid listing dates.";
    return { success: false, error: firstMessage, fieldErrors };
  }

  if (data.intent === "publish") {
    if (!hasPublishFields(data)) {
      return {
        success: false,
        error: "Complete all required listing details before publishing.",
        fieldErrors,
      };
    }
    return {
      success: true,
      data: {
        status: "available",
        title: data.title,
        description: data.description,
        category: data.category,
        servings: data.servings,
        expiresAt: data.expiresAt,
        pickupDeadline: data.pickupDeadline,
        area: data.area,
        address: data.address,
        lat: data.lat,
        lng: data.lng,
      },
    };
  }

  return {
    success: true,
    data: {
      status: "draft",
      title: data.title || undefined,
      description: data.description,
      category: data.category || undefined,
      servings: data.servings,
      expiresAt: data.expiresAt,
      pickupDeadline: data.pickupDeadline,
      area: data.area ?? "",
      address: data.address ?? "",
      lat: data.lat,
      lng: data.lng,
    },
  };
}
