import { requireApiRole } from "@/lib/permissions";
import { cancelListingClaim, claimListingAtomically } from "@/lib/services/claims";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const access = await requireApiRole(["charity"]);
  if ("response" in access) return access.response;

  const { id } = await context.params;
  const result = await claimListingAtomically(id, access.user.id);

  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ listing: result.listing });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const access = await requireApiRole(["charity", "admin"]);
  if ("response" in access) return access.response;

  const { id } = await context.params;
  const result = await cancelListingClaim(
    id,
    access.user.id,
    access.user.role === "admin",
  );
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status });
  }

  return Response.json({ success: true });
}
