"use client";

import { useEffect, useState } from "react";

type Organization = { id: string; name: string; slug: string; capacity: number; pickupLeadMinutes: number };

export function AdminVerificationQueue() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [message, setMessage] = useState("Loading pending organizations…");
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/admin/organizations", { cache: "no-store" })
      .then(async (response) => ({ response, payload: await response.json() }))
      .then(({ response, payload }) => {
        if (!active) return;
        if (!response.ok) {
          setMessage(payload.error ?? "Could not load pending organizations.");
          return;
        }
        setOrganizations(payload.organizations);
        setMessage(payload.organizations.length ? "" : "There are no charities waiting for review.");
      })
      .catch(() => { if (active) setMessage("Could not load pending organizations."); });
    return () => { active = false; };
  }, []);

  async function verify(id: string) {
    setBusyId(id);
    const response = await fetch("/api/admin/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const payload = await response.json();
    setBusyId("");
    if (!response.ok) {
      setMessage(payload.error ?? "Verification failed.");
      return;
    }
    setOrganizations((current) => current.filter((organization) => organization.id !== id));
    setMessage(`${payload.organization.name} is verified and ready to participate.`);
  }

  return <section style={{ display: "grid", gap: 14, marginTop: 28 }}>
    {organizations.map((organization) => (
      <article key={organization.id} style={cardStyle}>
        <div><h2 style={{ margin: "0 0 6px" }}>{organization.name}</h2><p style={{ color: "var(--muted)", margin: 0 }}>{organization.capacity} person capacity · {organization.pickupLeadMinutes} minute pickup lead</p></div>
        <button className="join-button" disabled={busyId === organization.id} onClick={() => void verify(organization.id)} style={{ border: 0, cursor: "pointer", minHeight: 42, paddingInline: 18 }}>{busyId === organization.id ? "Verifying…" : "Verify charity"}</button>
      </article>
    ))}
    {message && <p role="status" style={{ color: "var(--muted)" }}>{message}</p>}
  </section>;
}

const cardStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, background: "white", border: "1px solid var(--border)", borderRadius: 14, padding: 20, flexWrap: "wrap" as const };
