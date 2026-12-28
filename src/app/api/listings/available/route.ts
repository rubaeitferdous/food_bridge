import { requireApiRole } from "@/lib/permissions";
import {
  getUserOrganization,
  listAvailableListingsForCharity,
  listCharityClaims,
} from "@/lib/services/claims";

export async function GET() {
  const access = await requireApiRole(["charity"]);
  if ("response" in access) return access.response;

  const organization = await getUserOrganization(access.user.id);
  const [listings, claims] = await Promise.all([
    listAvailableListingsForCharity(organization),
    organization ? listCharityClaims(organization.id) : Promise.resolve([]),
  ]);

  return Response.json({ organization, listings, claims });
}
