import { requireApiRole } from "@/lib/permissions";
import { getImpactMetrics } from "@/lib/services/deliveries";

export async function GET() {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  const impact = await getImpactMetrics();
  return Response.json({ impact });
}
