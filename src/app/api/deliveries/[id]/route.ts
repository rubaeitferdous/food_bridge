import { z } from "zod";
import { requireApiRole } from "@/lib/permissions";
import { updateDeliveryStatus } from "@/lib/services/deliveries";

const updateSchema = z.object({
  status: z.enum(["picked_up", "delivered", "failed"]),
  deliveredServings: z.coerce.number().int().min(0).max(10000).optional(),
  pickupCode: z.string().regex(/^\d{4}$/).optional(),
  failureReason: z.string().trim().min(1).max(500).optional(),
}).superRefine((value, context) => {
  if (value.status === "picked_up" && !value.pickupCode) {
    context.addIssue({
      code: "custom",
      path: ["pickupCode"],
      message: "A four-digit pickup code is required to confirm handover.",
    });
  }
  if (value.status === "failed" && !value.failureReason) {
    context.addIssue({
      code: "custom",
      path: ["failureReason"],
      message: "A reason is required when delivery fails.",
    });
  }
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
      {
        error:
          "Provide a valid status, a four-digit pickupCode when marking picked up, whole deliveredServings when marking delivered, or a failureReason when marking failed.",
      },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const result = await updateDeliveryStatus(
    id,
    access.user.id,
    parsed.data.status,
    parsed.data.deliveredServings,
    parsed.data.pickupCode,
    parsed.data.failureReason,
  );

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ delivery: result.delivery });
}
