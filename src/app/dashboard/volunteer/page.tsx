import { VolunteerDeliveriesPanel } from "@/components/dashboard/volunteer-deliveries-panel";
import { requireRole } from "@/lib/require-user";
import { listVolunteerDeliveries } from "@/lib/services/deliveries";

export const instant = false;

export default async function VolunteerDashboard() {
  const user = await requireRole(["volunteer"]);
  const deliveries = await listVolunteerDeliveries(user.id);

  return (
    <main className="page-container" style={{ paddingBlock: 56 }}>
      <p style={{ color: "var(--green)", fontWeight: 700, margin: "0 0 6px" }}>
        Welcome, {user.name}
      </p>
      <h1 style={{ fontSize: 38, margin: "0 0 8px" }}>Assigned deliveries</h1>
      <p style={{ color: "var(--muted)", margin: 0 }}>
        Update the status at each step from pickup to completed delivery.
      </p>
      <VolunteerDeliveriesPanel initialDeliveries={deliveries} />
    </main>
  );
}
