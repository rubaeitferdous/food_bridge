import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { requireApiRole } from "@/lib/permissions";
import { OrganizationModel } from "@/models/organization";

export async function GET() {
  const access = await requireApiRole(["admin"]);
  if ("response" in access) return access.response;
  await connectToDatabase();
  const organizations = await OrganizationModel.find({ type: "charity", verified: false })
    .select("name slug capacity lat lng pickupLeadMinutes createdAt")
    .sort({ createdAt: 1 })
    .lean();
  return Response.json({
    organizations: organizations.map(({ _id, name, slug, capacity, pickupLeadMinutes }) => ({
      id: _id.toString(), name, slug, capacity, pickupLeadMinutes,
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
    { $set: { verified: true } },
    { returnDocument: "after", runValidators: true },
  ).select("name slug verified").lean();
  if (!organization) return Response.json({ error: "Pending charity organization not found." }, { status: 404 });
  return Response.json({ organization: { id: organization._id.toString(), name: organization.name, slug: organization.slug, verified: organization.verified } });
}
