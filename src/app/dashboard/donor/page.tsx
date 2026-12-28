import { DonorListingsTable } from "@/components/dashboard/donor-listings-table";
import { requireRole } from "@/lib/require-user";
import { listDonorListings } from "@/lib/services/listings";

export const instant = false;

export default async function DonorDashboard() {
  const user = await requireRole(["donor"]);
  const listings = await listDonorListings(user.id);

  return (
    <main className="page-container" style={{ paddingBlock: 56 }}>
      <p style={{ color: "var(--green)", fontWeight: 700, margin: "0 0 6px" }}>
        Welcome, {user.name}
      </p>
      <h1 style={{ fontSize: 38, margin: "0 0 8px" }}>Your donations</h1>
      <p style={{ color: "var(--muted)", margin: 0 }}>
        Share surplus food, keep expiry times accurate, and follow each handoff.
      </p>
      <DonorListingsTable listings={listings} />
    </main>
  );
}
