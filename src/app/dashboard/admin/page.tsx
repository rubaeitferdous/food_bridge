import { AdminVerificationQueue } from "@/components/admin-verification-queue";
import { requireRole } from "@/lib/require-user";

export const instant = false;

export default async function AdminDashboard() {
  const user = await requireRole(["admin"]);
  return <main className="page-container" style={{ paddingBlock: 64 }}><p style={{ color: "var(--green)", fontWeight: 700 }}>Welcome, {user.name}</p><h1 style={{ fontSize: 40 }}>Admin dashboard</h1><p style={{ color: "var(--muted)" }}>Review charity applications and manage platform access.</p><h2 style={{ marginTop: 40 }}>Charity verification</h2><AdminVerificationQueue /></main>;
}
