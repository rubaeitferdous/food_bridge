import { z } from "zod";
import { runAgent } from "@/lib/ai/agent";
import { complete } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import {
  buildFallbackDraft,
  buildListingEvidence,
  findMissingListingFields,
} from "@/lib/ai/tools/listing-rules";
import { requireApiRole } from "@/lib/permissions";

const requestSchema = z.object({
  title: z.string().max(160).optional(),
  category: z.string().max(80).optional(),
  servings: z.union([z.number(), z.string(), z.null()]).optional(),
  expiresAt: z.string().max(64).optional(),
  pickupDeadline: z.string().max(64).optional(),
  description: z.string().max(1200).optional(),
  language: z.enum(["en", "bn"]).default("en"),
});

function parseServings(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export async function POST(request: Request) {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid draft request." }, { status: 400 });
  }

  const input = {
    title: parsed.data.title,
    category: parsed.data.category,
    servings: parseServings(parsed.data.servings),
    expiresAt: parsed.data.expiresAt,
    pickupDeadline: parsed.data.pickupDeadline,
    description: parsed.data.description,
    language: parsed.data.language,
  };

  const missingFields = findMissingListingFields(input);
  const evidence = buildListingEvidence(input);
  const fallbackDraft = buildFallbackDraft(input);
  const generatedAt = new Date().toISOString();

  if (process.env.AI_AGENTS_ENABLED !== "true") {
    return Response.json({
      mode: "fallback",
      generatedAt,
      missingFields,
      evidence,
      draft: fallbackDraft,
      notice: "AI is turned off — showing a draft built strictly from your entered food facts.",
    });
  }

  if (evidence.length === 0) {
    return Response.json({
      mode: "fallback",
      generatedAt,
      missingFields,
      evidence,
      draft: fallbackDraft,
      notice: "Add at least a food name, category, servings, or food details to generate a draft.",
    });
  }

  const quota = await consumeAiQuota(access.user.id);
  if (!quota.allowed) {
    return Response.json({
      mode: "fallback",
      generatedAt,
      missingFields,
      evidence,
      draft: fallbackDraft,
      notice: quota.message,
    });
  }

  const run = await runAgent({
    task: `Write a clear, concise food listing title in \`summary\` and 1–2 readable description sentences in \`suggestions\` using ONLY the supplied food facts. Write the entire draft in ${input.language === "bn" ? "Bangla" : "English"}. Never invent or guess expiry times, ingredients, allergens, or storage conditions. Never include names, phone numbers, emails, or addresses.`,
    read: async () => evidence,
    complete: (system, data) => complete(system, data),
  });

  if (run.mode === "fallback") {
    return Response.json({
      mode: "fallback",
      generatedAt: run.generatedAt,
      missingFields,
      evidence: run.evidence,
      draft: fallbackDraft,
      notice: "AI unavailable — showing a draft built strictly from your entered food facts.",
    });
  }

  const draftedDescription = run.output.suggestions.map((s) => s.text).join(" ").trim();

  return Response.json({
    mode: "live",
    provider: run.provider,
    model: run.model,
    generatedAt: run.generatedAt,
    missingFields,
    evidence: run.evidence,
    draft: {
      title: run.output.summary.slice(0, 160),
      description: draftedDescription.slice(0, 1200) || fallbackDraft.description,
    },
  });
}
