import { AdminVerificationQueue } from "@/components/admin-verification-queue";
import { AdminDeliveryPanel } from "@/components/dashboard/admin-delivery-panel";
import { requireRole } from "@/lib/require-user";
import { getAdminDeliveryOverview } from "@/lib/services/deliveries";

export const instant = false;

export default async function AdminDashboard() {
  const user = await requireRole(["admin"]);
  const overview = await getAdminDeliveryOverview();

  return (
    <main className="page-container" style={{ paddingBlock: 56 }}>
      <p style={{ color: "var(--green)", fontWeight: 700, margin: "0 0 6px" }}>
        Welcome, {user.name}
      </p>
      <h1 style={{ fontSize: 38, margin: "0 0 8px" }}>Admin dashboard</h1>
      <p style={{ color: "var(--muted)", margin: 0 }}>
        Live platform impact, volunteer assignment, and charity verification.
      </p>

      <AdminDeliveryPanel initialOverview={overview} />

      <h2 style={{ marginTop: 40 }}>Charity verification</h2>
      <AdminVerificationQueue />
    </main>
  );
}
