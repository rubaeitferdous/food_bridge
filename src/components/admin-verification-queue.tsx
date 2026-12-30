"use client";

import { useEffect, useState } from "react";

type Organization = {
  id: string;
  name: string;
  slug: string;
  capacity: number;
  pickupLeadMinutes: number;
  rejectReason: string | null;
};

export function AdminVerificationQueue() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [message, setMessage] = useState("Loading pending organizations…");
  const [busyId, setBusyId] = useState("");
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});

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
    try {
      const response = await fetch("/api/admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(payload.error ?? "Verification failed.");
        return;
      }
      setOrganizations((current) => current.filter((organization) => organization.id !== id));
      setMessage(`${payload.organization.name} is verified and ready to participate.`);
    } catch {
      setMessage("Network error while verifying. Please try again.");
    } finally {
      setBusyId("");
    }
  }

  async function reject(id: string) {
    const rejectReason = rejectionReasons[id]?.trim();
    if (!rejectReason) {
      setMessage("Enter a reason before rejecting an organization.");
      return;
    }

    setBusyId(id);
    try {
      const response = await fetch("/api/admin/organizations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, rejectReason }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(payload.error ?? "Could not save rejection reason.");
        return;
      }
      setOrganizations((current) =>
        current.map((organization) =>
          organization.id === id ? { ...organization, rejectReason } : organization,
        ),
      );
      setMessage(`${payload.organization.name} was rejected with the stated reason.`);
    } catch {
      setMessage("Network error while rejecting. Please try again.");
    } finally {
      setBusyId("");
    }
  }

  return <section style={{ display: "grid", gap: 14, marginTop: 28 }}>
    {organizations.map((organization) => (
      <article key={organization.id} style={cardStyle}>
        <div style={{ flex: "1 1 260px" }}>
          <h2 style={{ margin: "0 0 6px" }}>{organization.name}</h2>
          <p style={{ color: "var(--muted)", margin: 0 }}>
            {organization.capacity} person capacity · {organization.pickupLeadMinutes} minute pickup lead
          </p>
          {organization.rejectReason && (
            <p style={{ color: "#991b1b", margin: "8px 0 0" }}>Last rejection: {organization.rejectReason}</p>
          )}
        </div>
        <div style={{ display: "grid", gap: 8, flex: "1 1 240px" }}>
          <textarea
            aria-label={`Reason for rejecting ${organization.name}`}
            value={rejectionReasons[organization.id] ?? organization.rejectReason ?? ""}
            onChange={(event) =>
              setRejectionReasons((current) => ({ ...current, [organization.id]: event.target.value }))
            }
            maxLength={500}
            placeholder="Reason required to reject"
            rows={2}
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button className="join-button" disabled={busyId === organization.id} onClick={() => void verify(organization.id)} style={{ border: 0, cursor: "pointer", minHeight: 42, paddingInline: 18 }}>{busyId === organization.id ? "Saving…" : "Verify charity"}</button>
            <button className="button button-white" disabled={busyId === organization.id} onClick={() => void reject(organization.id)} style={{ minHeight: 42 }}>{busyId === organization.id ? "Saving…" : "Reject"}</button>
          </div>
        </div>
      </article>
    ))}
    {message && <p role="status" style={{ color: "var(--muted)" }}>{message}</p>}
  </section>;
}

const cardStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20, background: "white", border: "1px solid var(--border)", borderRadius: 14, padding: 20, flexWrap: "wrap" as const };
