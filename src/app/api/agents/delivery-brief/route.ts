import { runAgent } from "@/lib/ai/agent";
import { complete } from "@/lib/ai/gateway";
import { consumeAiQuota } from "@/lib/ai/quota";
import { formatDeliveryBrief, selectTodaysPickups } from "@/lib/delivery-brief";
import { redactFoodNotes } from "@/lib/ai/tools/listing-rules";
import { requireApiRole } from "@/lib/permissions";
import { listVolunteerDeliveries } from "@/lib/services/deliveries";

export async function POST() {
  const access = await requireApiRole(["volunteer"]);
  if ("response" in access) return access.response;

  const now = new Date();
  const assigned = await listVolunteerDeliveries(access.user.id);
  const scheduled = assigned.map((delivery) => ({
    id: delivery.id,
    title: delivery.listingTitle,
    pickupDeadline: delivery.pickupDeadline,
    listingServings: delivery.listingServings,
    status: delivery.status,
  }));
  const pickups = selectTodaysPickups(scheduled, now);
  const generatedAt = now.toISOString();
  const fallback = (notice: string) => ({
    mode: "fallback" as const,
    generatedAt,
    brief: formatDeliveryBrief(pickups),
    pickups,
    notice,
  });

  if (!pickups.length) return Response.json(fallback("No assigned pickups are due today."));
  if (process.env.AI_AGENTS_ENABLED !== "true") {
    return Response.json(fallback("AI is turned off; showing pickups in deadline order."));
  }

  const quota = await consumeAiQuota(access.user.id);
  if (!quota.allowed) return Response.json(fallback(quota.message));

  const facts = pickups.map((pickup, index) => ({
    id: `E${index + 1}`,
    text: `Pickup ${index + 1}: ${redactFoodNotes(pickup.title)}, ${pickup.listingServings} servings, deadline ${pickup.pickupDeadline}, status ${pickup.status}.`,
  }));
  const run = await runAgent({
    task: "Create a concise volunteer delivery brief for today. Keep the supplied deadline order, call out the earliest pickup first, and use only the listed food, serving, time, and status facts. Do not infer travel time, addresses, or safety.",
    read: async () => facts,
    complete: (system, data) => complete(system, data),
  });

  if (run.mode === "fallback") {
    return Response.json(fallback("AI is unavailable; showing pickups in deadline order."));
  }

  return Response.json({
    mode: "live",
    provider: run.provider,
    model: run.model,
    generatedAt: run.generatedAt,
    brief: run.output.summary,
    pickups,
  });
}
