import { CharityBrowsePanel } from "@/components/dashboard/charity-browse-panel";
import { requireRole } from "@/lib/require-user";
import {
  getUserOrganization,
  listAvailableListingsForCharity,
  listCharityClaims,
  listRecentClaims,
} from "@/lib/services/claims";

export const instant = false;

export default async function CharityDashboard() {
  const user = await requireRole(["charity"]);
  const organization = await getUserOrganization(user.id);
  const now = new Date();
  const [listings, claims, recentClaims] = await Promise.all([
    listAvailableListingsForCharity(organization, now),
    organization ? listCharityClaims(organization.id) : Promise.resolve([]),
    listRecentClaims(now),
  ]);

  return (
    <main className="page-container" style={{ paddingBlock: 56 }}>
      <p style={{ color: "var(--green)", fontWeight: 700, margin: "0 0 6px" }}>
        Charity{organization?.verified ? " · Verified" : " · Pending verification"}
      </p>
      <h1 style={{ fontSize: 38, margin: "0 0 8px" }}>Available food</h1>
      <p style={{ color: "var(--muted)", margin: 0 }}>
        Only unexpired listings appear here. Verified charities can claim eligible listings atomically.
      </p>
      <CharityBrowsePanel
        initialOrg={organization}
        initialListings={listings}
        initialClaims={claims}
        initialRecentClaims={recentClaims}
        referenceNowMs={now.getTime()}
      />
    </main>
  );
}
