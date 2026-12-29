import { requireApiRole } from "@/lib/permissions";
import { resetDeliveryPickupCode } from "@/lib/services/deliveries";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  const { id } = await context.params;
  const result = await resetDeliveryPickupCode(id);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ success: true });
}
