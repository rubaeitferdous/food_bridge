import { z } from "zod";
import sharp from "sharp";
import { completeWithImage } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import { requireApiRole } from "@/lib/permissions";
import { LISTING_CATEGORIES } from "@/lib/validators/listing";

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function parseSuggestion(text: string): { title: string; category: string } | null {
  try {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    const parsed: unknown = JSON.parse(cleaned);
    const schema = z.object({
      title: z.string().trim().min(2).max(120),
      category: z.enum(LISTING_CATEGORIES),
    });
    const result = schema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 2_100_000) {
    return Response.json({ error: "Photo must be 2 MB or smaller." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "A multipart photo upload is required." }, { status: 400 });
  }

  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return Response.json({ error: "Choose a food photo to get suggestions." }, { status: 400 });
  }
  if (photo.size > 2_000_000) {
    return Response.json({ error: "Photo must be 2 MB or smaller." }, { status: 413 });
  }
  if (!imageTypes.has(photo.type)) {
    return Response.json({ error: "Use a JPEG, PNG, or WebP food photo." }, { status: 415 });
  }

  const fallback = {
    mode: "fallback" as const,
    generatedAt: new Date().toISOString(),
    suggestion: null,
    notice: "Photo suggestions need an enabled AI provider. Avoid photos containing people or documents. You can still enter the title and category yourself.",
  };
  if (process.env.AI_AGENTS_ENABLED !== "true") return Response.json(fallback);

  let optimizedPhoto: Buffer;
  try {
    optimizedPhoto = await sharp(Buffer.from(await photo.arrayBuffer()), {
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return Response.json({ error: "This photo could not be processed. Choose another image." }, { status: 415 });
  }

  const quota = await consumeAiQuota(access.user.id);
  if (!quota.allowed) {
    return Response.json({ ...fallback, notice: quota.message });
  }

  const base64 = optimizedPhoto.toString("base64");
  try {
    const reply = await completeWithImage(
      `Look at the supplied food photo and suggest only a short, neutral food title and one category from this exact list: ${LISTING_CATEGORIES.join(", ")}. Use only visible information. Do not infer ingredients, allergens, freshness, safety, storage, serving count, or expiry. If unsure, use category "Other". Return JSON only: {"title":"...","category":"..."}.`,
      "Suggest a title and category for this food photo.",
      { mimeType: "image/jpeg", base64 },
    );
    const suggestion = parseSuggestion(reply.text);
    if (!suggestion) {
      return Response.json({
        ...fallback,
        notice: "The photo assistant could not produce a valid suggestion. Enter the title and category yourself.",
      });
    }

    return Response.json({
      mode: "live",
      generatedAt: new Date().toISOString(),
      provider: reply.provider,
      model: reply.model,
      suggestion,
      notice: "Review this visual suggestion. It does not assess food safety or ingredients.",
    });
  } catch {
    return Response.json({
      ...fallback,
      notice: "The photo assistant is unavailable. Enter the title and category yourself.",
    });
  }
}
