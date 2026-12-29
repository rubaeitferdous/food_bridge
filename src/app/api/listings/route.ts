import { requireApiRole } from "@/lib/permissions";
import { createDonorListing, listDonorListings } from "@/lib/services/listings";
import { validateListingPayload } from "@/lib/validators/listing";

export async function GET() {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

  const listings = await listDonorListings(access.user.id);
  return Response.json({ listings });
}

export async function POST(request: Request) {
  const access = await requireApiRole(["donor"]);
  if ("response" in access) return access.response;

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
  if (validation.data.status === "cancelled") {
    return Response.json({ error: "Only an existing draft or available listing can be cancelled." }, { status: 400 });
  }

  const listing = await createDonorListing(access.user.id, validation.data);
  return Response.json({ listing }, { status: 201 });
}
