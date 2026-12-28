import { z } from "zod";
import { requireApiRole } from "@/lib/permissions";
import { updateDeliveryStatus } from "@/lib/services/deliveries";

const updateSchema = z.object({
  status: z.enum(["picked_up", "delivered"]),
  deliveredServings: z.coerce.number().int().min(0).max(10000).optional(),
});

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const access = await requireApiRole(["volunteer"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "status must be 'picked_up' or 'delivered'." },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const result = await updateDeliveryStatus(
    id,
    access.user.id,
    parsed.data.status,
    parsed.data.deliveredServings,
  );

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ delivery: result.delivery });
}
