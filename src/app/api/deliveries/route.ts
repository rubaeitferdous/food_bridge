import { z } from "zod";
import { requireApiRole } from "@/lib/permissions";
import {
  assignVolunteerToListing,
  getAdminDeliveryOverview,
  listVolunteerDeliveries,
} from "@/lib/services/deliveries";

const assignSchema = z.object({
  listingId: z.string().trim().min(1),
  volunteerId: z.string().trim().min(1),
});

export async function GET() {
  const access = await requireApiRole(["admin", "volunteer"]);
  if ("response" in access) return access.response;

  if (access.user.role === "admin") {
    const overview = await getAdminDeliveryOverview();
    return Response.json(overview);
  }

  const deliveries = await listVolunteerDeliveries(access.user.id);
  return Response.json({ deliveries });
}

export async function POST(request: Request) {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const parsed = assignSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "listingId and volunteerId are required." },
      { status: 400 },
    );
  }

  const result = await assignVolunteerToListing(parsed.data.listingId, parsed.data.volunteerId);
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ delivery: result.delivery }, { status: 201 });
}
