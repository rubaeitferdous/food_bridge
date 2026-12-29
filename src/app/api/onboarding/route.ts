import { randomUUID } from "node:crypto";
import type { UserRole } from "@/models/user";
import { z } from "zod";
import { connectToDatabase } from "@/lib/db";
import { requireApiUser } from "@/lib/permissions";
import { OrganizationModel } from "@/models/organization";
import { UserModel } from "@/models/user";

const publicRole = z.enum(["donor", "charity", "volunteer"]);
const onboardingSchema = z.object({
  role: publicRole,
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  area: z.string().trim().min(2).max(120),
  organization: z.object({
    name: z.string().trim().min(2).max(160),
    capacity: z.coerce.number().int().min(1).max(10000),
    pickupLeadMinutes: z.coerce.number().int().min(0).max(1440).default(30),
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
  }).optional(),
});

export async function POST(request: Request) {
  const access = await requireApiUser();
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }
  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Complete the required profile details." },
      { status: 400 },
    );
  }

  await connectToDatabase();
  const user = await UserModel.findById(access.user.id)
    .select("role organizationId")
    .lean<{ role?: string | null; organizationId?: import("mongoose").Types.ObjectId | null } | null>();
  if (!user) return Response.json({ error: "Account not found." }, { status: 404 });
  if (user.role === "admin") {
    return Response.json({ error: "Administrator profiles are managed by the seed process." }, { status: 403 });
  }
  if (user.role && user.role !== parsed.data.role) {
    return Response.json({ error: "Your role is already set and cannot be changed here." }, { status: 409 });
  }
  if (parsed.data.role === "charity" && !user.organizationId && !parsed.data.organization) {
    return Response.json({ error: "Charity organization details are required." }, { status: 400 });
  }

  let createdOrganization: { _id: import("mongoose").Types.ObjectId } | null = null;
  if (parsed.data.role === "charity" && !user.organizationId && parsed.data.organization) {
    const org = parsed.data.organization;
    createdOrganization = await OrganizationModel.create({
      slug: `${org.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "charity"}-${randomUUID().slice(0, 8)}`,
      name: org.name,
      type: "charity",
      verified: false,
      capacity: org.capacity,
      reservedServings: 0,
      lat: org.lat,
      lng: org.lng,
      pickupLeadMinutes: org.pickupLeadMinutes,
    });
  }

  const updated = await UserModel.findOneAndUpdate(
    {
      email: access.user.email,
      role: (user.role ?? null) as UserRole | null,
      organizationId: user.organizationId ?? null,
    },
    {
      $set: {
        role: parsed.data.role,
        name: parsed.data.name,
        phone: parsed.data.phone,
        area: parsed.data.area,
        ...(createdOrganization ? { organizationId: createdOrganization._id } : {}),
      },
    },
    { returnDocument: "after", runValidators: true },
  ).lean();

  if (!updated) {
    if (createdOrganization) await OrganizationModel.deleteOne({ _id: createdOrganization._id });
    return Response.json({ error: "Profile changed concurrently. Refresh and try again." }, { status: 409 });
  }

  return Response.json({
    role: parsed.data.role,
    organizationVerified: parsed.data.role === "charity" ? false : null,
  });
}
