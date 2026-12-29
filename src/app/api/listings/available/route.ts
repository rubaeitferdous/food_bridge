import { requireApiRole } from "@/lib/permissions";
import {
  getUserOrganization,
  listAvailableListingsForCharity,
  listCharityClaims,
  listRecentClaims,
} from "@/lib/services/claims";

export async function GET() {
  const access = await requireApiRole(["charity"]);
  if ("response" in access) return access.response;

  const organization = await getUserOrganization(access.user.id);
  const [listings, claims, recentClaims] = await Promise.all([
    listAvailableListingsForCharity(organization),
    organization ? listCharityClaims(organization.id) : Promise.resolve([]),
    listRecentClaims(),
  ]);

  return Response.json({ organization, listings, claims, recentClaims });
}
