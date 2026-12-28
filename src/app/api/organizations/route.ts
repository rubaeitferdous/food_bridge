import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireApiRole } from "@/lib/permissions";
import { getUserOrganization } from "@/lib/services/claims";
import { OrganizationModel } from "@/models/organization";
import { UserModel } from "@/models/user";

const createCharityOrgSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required.").max(160),
  capacity: z.coerce.number().finite().int().min(1, "Capacity must be at least 1.").max(10000),
  pickupLeadMinutes: z.coerce.number().finite().int().min(0).max(1440).default(30),
  lat: z.coerce.number().finite().min(-90).max(90).default(23.76),
  lng: z.coerce.number().finite().min(-180).max(180).default(90.39),
});

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || "charity"}-${suffix}`;
}

export async function POST(request: Request) {
  const access = await requireApiRole(["charity"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const parsed = createCharityOrgSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid organization details." },
      { status: 400 },
    );
  }

  await connectToDatabase();
  const existing = await getUserOrganization(access.user.id);
  if (existing) {
    return Response.json({ error: "Your account is already linked to an organization." }, { status: 409 });
  }

  // Never accept `verified` or `type` from client requests.
  const organization = await OrganizationModel.create({
    slug: slugify(parsed.data.name),
    name: parsed.data.name,
    type: "charity",
    verified: false,
    capacity: parsed.data.capacity,
    pickupLeadMinutes: parsed.data.pickupLeadMinutes,
    lat: parsed.data.lat,
    lng: parsed.data.lng,
  });

  await UserModel.findByIdAndUpdate(access.user.id, {
    $set: { organizationId: organization._id },
  });

  return Response.json(
    {
      organization: {
        id: organization._id.toString(),
        name: organization.name,
        slug: organization.slug,
        type: organization.type,
        verified: organization.verified,
        capacity: organization.capacity,
        lat: organization.lat,
        lng: organization.lng,
        pickupLeadMinutes: organization.pickupLeadMinutes,
      },
    },
    { status: 201 },
  );
}
