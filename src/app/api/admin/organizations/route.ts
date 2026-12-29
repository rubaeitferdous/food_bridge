import { z } from "zod";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requireApiRole } from "@/lib/permissions";
import { createUserNotifications, getOrganizationUserIds } from "@/lib/services/notifications";
import { OrganizationModel } from "@/models/organization";

export async function GET() {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;
  await connectToDatabase();
  const organizations = await OrganizationModel.find({ type: "charity", verified: false })
    .select("name slug capacity lat lng pickupLeadMinutes rejectReason createdAt")
    .sort({ createdAt: 1 })
    .lean();
  return Response.json({
    organizations: organizations.map(({ _id, name, slug, capacity, pickupLeadMinutes, rejectReason }) => ({
      id: _id.toString(), name, slug, capacity, pickupLeadMinutes, rejectReason,
    })),
  });
}

export async function POST(request: Request) {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A JSON request body is required." }, { status: 400 });
  }
  const id = (body as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || !Types.ObjectId.isValid(id)) {
    return Response.json({ error: "A valid organization id is required." }, { status: 400 });
  }

  await connectToDatabase();
  const organization = await OrganizationModel.findOneAndUpdate(
    { _id: new Types.ObjectId(id), type: "charity", verified: false },
    { $set: { verified: true, rejectReason: null } },
    { returnDocument: "after", runValidators: true },
  ).select("name slug verified").lean();
  if (!organization) return Response.json({ error: "Pending charity organization not found." }, { status: 404 });
  await createUserNotifications(await getOrganizationUserIds(organization._id), {
    type: "organization_decision",
    title: "Organization approved",
    message: `${organization.name} has been verified and can now claim food.`,
  });
  return Response.json({ organization: { id: organization._id.toString(), name: organization.name, slug: organization.slug, verified: organization.verified } });
}

export async function PATCH(request: Request) {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A JSON request body is required." }, { status: 400 });
  }
  const parsed = z.object({
    id: z.string().refine((value) => Types.ObjectId.isValid(value)),
    rejectReason: z.string().trim().min(1).max(500),
  }).safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Provide an organization id and rejection reason." }, { status: 400 });
  }

  await connectToDatabase();
  const organization = await OrganizationModel.findOneAndUpdate(
    { _id: new Types.ObjectId(parsed.data.id), type: "charity", verified: false },
    { $set: { rejectReason: parsed.data.rejectReason } },
    { returnDocument: "after", runValidators: true },
  ).select("_id name").lean();
  if (!organization) {
    return Response.json({ error: "Pending charity organization not found." }, { status: 404 });
  }

  await createUserNotifications(await getOrganizationUserIds(organization._id), {
    type: "organization_decision",
    title: "Organization needs changes",
    message: `${organization.name} was not approved: ${parsed.data.rejectReason}`,
  });
  return Response.json({ organization: { id: organization._id.toString(), name: organization.name } });
}
