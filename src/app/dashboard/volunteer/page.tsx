import { requireRole } from "@/lib/require-user";

export const instant = false;

export default async function VolunteerDashboard() {
  const user = await requireRole(["volunteer"]);
  return <main className="page-container" style={{ paddingBlock: 64 }}><p style={{ color: "var(--green)", fontWeight: 700 }}>Welcome, {user.name}</p><h1 style={{ fontSize: 40 }}>Volunteer dashboard</h1><p style={{ color: "var(--muted)" }}>Coordinate pickups and keep everyone informed as food moves.</p><section style={panelStyle}><h2>Your deliveries</h2><p>Pickup assignments and delivery updates will appear here.</p></section></main>;
}

const panelStyle = { background: "white", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginTop: 30 } as const;
