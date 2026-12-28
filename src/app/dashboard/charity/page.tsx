import { requireRole } from "@/lib/require-user";

export const instant = false;

export default async function CharityDashboard() {
  const user = await requireRole(["charity"]);
  return <main className="page-container" style={{ paddingBlock: 64 }}><p style={{ color: "var(--green)", fontWeight: 700 }}>Welcome, {user.name}</p><h1 style={{ fontSize: 40 }}>Charity dashboard</h1><p style={{ color: "var(--muted)" }}>Find nearby food and coordinate pickups for your community.</p><section style={panelStyle}><h2>Available food</h2><p>Nearby listings and your claimed pickups will appear here.</p></section></main>;
}

const panelStyle = { background: "white", border: "1px solid var(--border)", borderRadius: 16, padding: 24, marginTop: 30 } as const;
