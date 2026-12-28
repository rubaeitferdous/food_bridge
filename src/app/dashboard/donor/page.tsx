import { requireRole } from "@/lib/require-user";

export const instant = false;

export default async function DonorDashboard() {
  const user = await requireRole(["donor"]);
  return <Dashboard title="Donor dashboard" name={user.name} detail="Share surplus food and follow each handoff from pickup to delivery." />;
}

function Dashboard({ title, name, detail }: { title: string; name: string; detail: string }) {
  return <main className="page-container" style={{ paddingBlock: 64 }}><p style={{ color: "var(--green)", fontWeight: 700 }}>Welcome, {name}</p><h1 style={{ fontSize: 40 }}>{title}</h1><p style={{ color: "var(--muted)" }}>{detail}</p><section style={panelStyle}><h2>Your food listings</h2><p>New listings and pickup updates will appear here.</p></section></main>;
}

const panelStyle = { background: "white", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginTop: 30 } as const;
