import { Types } from "mongoose";
import { requireApiRole } from "@/lib/permissions";
import { getDonorListingById, updateDonorListing } from "@/lib/services/listings";
import { validateListingPayload } from "@/lib/validators/listing";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  const listing = await getDonorListingById(access.user.id, id);
  if (!listing) {
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  return Response.json({ listing });
}

export async function PATCH(request: Request, context: RouteContext) {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "A valid JSON request body is required." }, { status: 400 });
  }

  const validation = validateListingPayload(body, new Date());
  if (!validation.success) {
    return Response.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400 },
    );
  }

  const result = await updateDonorListing(access.user.id, id, validation.data);
  if (!result.ok) {
    if (result.reason === "not_editable") {
      return Response.json(
        { error: "Claimed, picked up, or delivered listings cannot be edited." },
        { status: 409 },
      );
    }
    return Response.json({ error: "Listing not found." }, { status: 404 });
  }

  return Response.json({ listing: result.listing });
}
