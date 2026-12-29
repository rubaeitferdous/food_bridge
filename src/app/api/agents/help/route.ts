import { z } from "zod";
import { complete } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import { findFaqMatch, HELP_FAQ } from "@/lib/help-faq";
import { redactFoodNotes } from "@/lib/ai/tools/listing-rules";
import { requireApiRole } from "@/lib/permissions";

const requestSchema = z.object({
  question: z.string().trim().min(2).max(500),
});

const faqIds = HELP_FAQ.map((entry) => entry.id) as [string, ...string[]];
const selectionSchema = z.object({ faqId: z.enum(faqIds) });

export async function POST(request: Request) {
  const access = await requireApiRole(["admin", "donor", "charity", "volunteer"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Ask a question with 2 to 500 characters." }, { status: 400 });
  }

  const question = redactFoodNotes(parsed.data.question).slice(0, 500);
  const fallbackFaq = findFaqMatch(question);
  const language = /[\u0980-\u09FF]/.test(question) ? "bn" : "en";
  const generatedAt = new Date().toISOString();
  let selectedFaq = fallbackFaq;
  let mode: "live" | "fallback" = "fallback";
  let provider: string | undefined;
  let model: string | undefined;

  if (process.env.AI_AGENTS_ENABLED === "true") {
    const quota = await consumeAiQuota(access.user.id);
    if (quota.allowed) {
      try {
        const result = await complete(
          "Choose the single FAQ id that best answers the question. Return JSON only as {\"faqId\":\"...\"}. You may only choose an id in the FAQ list; never write an answer or use outside knowledge.",
          JSON.stringify({
            question,
            faq: HELP_FAQ.map(({ id, question: faqQuestion, answer, answerBn }) => ({
              id,
              question: faqQuestion,
              answer,
              answerBn,
            })),
          }),
        );
        const cleaned = result.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
        const selection = selectionSchema.safeParse(JSON.parse(cleaned));
        if (selection.success) {
          selectedFaq = HELP_FAQ.find((entry) => entry.id === selection.data.faqId) ?? fallbackFaq;
          mode = "live";
          provider = result.provider;
          model = result.model;
        }
      } catch {
        mode = "fallback";
      }
    }
  }

  if (!selectedFaq) {
    return Response.json({
      mode: "fallback",
      generatedAt,
      answer:
        language === "bn"
          ? "আমি শুধু FoodBridge-এর সহায়তা FAQ থেকে উত্তর দিতে পারি। পোস্ট, দাবি, মেয়াদ বা পিকআপ সম্পর্কে জিজ্ঞাসা করুন।"
          : "I can only answer from the FoodBridge help FAQ. Ask about posting, claiming, expiry, or pickup.",
      source: "FoodBridge help FAQ",
    });
  }

  return Response.json({
    mode,
    generatedAt,
    ...(provider ? { provider } : {}),
    ...(model ? { model } : {}),
    answer: language === "bn" ? selectedFaq.answerBn : selectedFaq.answer,
    source: selectedFaq.question,
  });
}
