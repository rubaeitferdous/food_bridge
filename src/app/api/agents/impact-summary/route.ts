import { runAgent } from "@/lib/ai/agent";
import { complete } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import { formatImpactReport } from "@/lib/impact-summary";
import { requireApiRole } from "@/lib/permissions";
import { getWeeklyImpactMetrics } from "@/lib/services/impact";

export async function POST() {
  const access = await requireApiRole(["admin", "donor"]);
  if ("response" in access) return access.response;

  const role = access.user.role === "donor" ? "donor" : "admin";
  const metrics = await getWeeklyImpactMetrics(role, access.user.id);
  const generatedAt = new Date().toISOString();
  const fallbackReport = formatImpactReport(metrics);
  const fallback = (notice: string) => ({
    mode: "fallback" as const,
    generatedAt,
    report: fallbackReport,
    notice,
    metrics,
  });

  if (process.env.AI_AGENTS_ENABLED !== "true") {
    return Response.json(fallback("AI is turned off; totals are calculated from verified records."));
  }

  const quota = await consumeAiQuota(access.user.id);
  if (!quota.allowed) return Response.json(fallback(quota.message));

  const facts = Object.entries(metrics).map(([key, value], index) => ({
    id: `E${index + 1}`,
    text: `${key}: ${value}`,
  }));
  const run = await runAgent({
    task: "Write a short, positive weekly impact report from the supplied numeric totals only. Do not invent causes, people reached beyond the servings count, or percentages.",
    read: async () => facts,
    complete: (system, data) => complete(system, data),
  });

  if (run.mode === "fallback") {
    return Response.json(fallback("AI is unavailable; showing the verified totals."));
  }

  return Response.json({
    mode: "live",
    provider: run.provider,
    model: run.model,
    generatedAt: run.generatedAt,
    report: run.output.summary,
    metrics,
  });
}
