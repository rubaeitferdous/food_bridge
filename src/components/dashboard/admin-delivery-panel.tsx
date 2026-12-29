"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ImpactSummaryPanel } from "@/components/agents/impact-summary-panel";
import { formatDhakaDateTime } from "@/lib/format-date";
import type { AdminDeliveryOverviewDto } from "@/lib/services/deliveries";

export function AdminDeliveryPanel({
  initialOverview,
}: {
  initialOverview: AdminDeliveryOverviewDto;
}) {
  const router = useRouter();
  const [overview, setOverview] = useState(initialOverview);
  const [selectedVolunteers, setSelectedVolunteers] = useState<Record<string, string>>({});
  const [busyListingId, setBusyListingId] = useState<string | null>(null);
  const [busyDeliveryId, setBusyDeliveryId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  async function assign(listingId: string) {
    const currentAssignment = overview.deliveries.find((delivery) => delivery.listingId === listingId);
    const volunteerId =
      selectedVolunteers[listingId] || currentAssignment?.volunteerId || overview.volunteers[0]?.id || "";
    if (!volunteerId) {
      setNotice({ type: "error", text: "No volunteer accounts are available to assign." });
      return;
    }

    setBusyListingId(listingId);
    setNotice(null);
    try {
      const response = await fetch("/api/deliveries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, volunteerId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setNotice({ type: "error", text: payload.error ?? "Assignment failed." });
        return;
      }

      setOverview((current) => ({
        ...current,
        unassignedClaims: current.unassignedClaims.filter((c) => c.listingId !== listingId),
        deliveries: [
          payload.delivery,
          ...current.deliveries.filter((item) => item.id !== payload.delivery.id),
        ],
      }));
      setNotice({
        type: "success",
        text: `Assigned ${payload.delivery.volunteerName} to "${payload.delivery.listingTitle}".`,
      });
      router.refresh();
    } catch {
      setNotice({ type: "error", text: "Network error while assigning volunteer." });
    } finally {
      setBusyListingId(null);
    }
  }

  async function resetPickupCode(deliveryId: string) {
    setBusyDeliveryId(deliveryId);
    setNotice(null);
    try {
      const response = await fetch(`/api/deliveries/${deliveryId}/reset-code`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) {
        setNotice({ type: "error", text: payload.error ?? "Could not reset pickup code." });
        return;
      }
      setNotice({ type: "success", text: "Pickup code reset. The donor can now see the new code." });
      router.refresh();
    } catch {
      setNotice({ type: "error", text: "Network error while resetting pickup code." });
    } finally {
      setBusyDeliveryId(null);
    }
  }

  const { impact } = overview;

  return (
    <div style={{ display: "grid", gap: 32, marginTop: 28 }}>
      <section aria-label="Platform impact">
        <div
          style={{
            display: "grid",
            gap: 14,
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          }}
        >
          <KpiCard label="Total listings" value={impact.totalListings} />
          <KpiCard label="Active (unexpired)" value={impact.activeListings} />
          <KpiCard label="Claimed / in transit" value={impact.claimedListings} />
          <KpiCard label="Delivered listings" value={impact.deliveredListings} />
          <KpiCard label="Servings delivered" value={impact.totalDeliveredServings} />
          <KpiCard label="Verified charities" value={impact.verifiedCharities} />
        </div>
        <a
          href="/api/admin/export"
          download
          className="button button-white"
          style={{ display: "inline-flex", marginTop: 12 }}
        >
          Export listings CSV
        </a>
      </section>

      <ImpactSummaryPanel />

      {notice && (
        <p
          role={notice.type === "error" ? "alert" : "status"}
          style={{
            margin: 0,
            padding: "12px 16px",
            borderRadius: 10,
            fontSize: 14,
            fontWeight: 600,
            background: notice.type === "error" ? "#fee2e2" : "#e7f4ea",
            color: notice.type === "error" ? "#991b1b" : "var(--green)",
          }}
        >
          {notice.text}
        </p>
      )}

      <section style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0 }}>Assign volunteers</h2>
        {overview.unassignedClaims.length === 0 ? (
          <div style={cardStyle}>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              All claimed listings already have volunteers assigned.
            </p>
          </div>
        ) : overview.volunteers.length === 0 ? (
          <div style={cardStyle}>
            <p style={{ margin: 0, color: "#9a3412", fontSize: 14 }}>
              There are claimed listings waiting, but no volunteer accounts exist yet.
            </p>
          </div>
        ) : (
          overview.unassignedClaims.map((claim) => (
            <article key={claim.listingId} style={rowStyle}>
              <div style={{ minWidth: 0 }}>
                <h3 style={{ margin: "0 0 4px", fontSize: 16 }}>
                  {claim.title} · {claim.servings} servings
                </h3>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                  Claimed by {claim.charityName} · Pickup by {formatDhakaDateTime(claim.pickupDeadline)}
                </p>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                <select
                  aria-label={`Select volunteer for ${claim.title}`}
                  value={selectedVolunteers[claim.listingId] ?? overview.volunteers[0]?.id ?? ""}
                  onChange={(event) =>
                    setSelectedVolunteers((current) => ({
                      ...current,
                      [claim.listingId]: event.target.value,
                    }))
                  }
                  style={selectStyle}
                >
                  {overview.volunteers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.email})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busyListingId === claim.listingId}
                  onClick={() => void assign(claim.listingId)}
                  className="button"
                  style={{
                    background: "var(--green)",
                    color: "#fff",
                    border: 0,
                    cursor: busyListingId === claim.listingId ? "not-allowed" : "pointer",
                  }}
                >
                  {busyListingId === claim.listingId ? "Assigning…" : "Assign"}
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      <section style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0 }}>Recent deliveries</h2>
        <div style={cardStyle}>
          {overview.deliveries.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              No deliveries have been assigned yet.
            </p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 600 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                    <th style={thStyle}>Listing</th>
                    <th style={thStyle}>Charity</th>
                    <th style={thStyle}>Volunteer</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Delivered</th>
                    <th style={thStyle}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.deliveries.map((d) => (
                    <tr key={d.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={tdStyle}>{d.listingTitle}</td>
                      <td style={tdStyle}>{d.charityName}</td>
                      <td style={tdStyle}>{d.volunteerName}</td>
                      <td style={tdStyle}>{d.status}</td>
                      <td style={tdStyle}>
                        {d.status === "delivered" ? `${d.deliveredServings} servings` : "—"}
                      </td>
                      <td style={tdStyle}>
                        {d.status === "assigned" && (
                          <div style={{ display: "grid", gap: 6 }}>
                            <select
                              aria-label={`Reassign volunteer for ${d.listingTitle}`}
                              value={selectedVolunteers[d.listingId] ?? d.volunteerId}
                              onChange={(event) =>
                                setSelectedVolunteers((current) => ({
                                  ...current,
                                  [d.listingId]: event.target.value,
                                }))
                              }
                              style={selectStyle}
                            >
                              {overview.volunteers.map((volunteer) => (
                                <option key={volunteer.id} value={volunteer.id}>
                                  {volunteer.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busyListingId === d.listingId}
                              onClick={() => void assign(d.listingId)}
                              className="button"
                              style={{ minHeight: 34, padding: "6px 10px" }}
                            >
                              {busyListingId === d.listingId ? "Updating…" : "Reassign"}
                            </button>
                            <button
                              type="button"
                              disabled={busyDeliveryId === d.id}
                              onClick={() => void resetPickupCode(d.id)}
                              className="button"
                              style={{ minHeight: 34, padding: "6px 10px" }}
                            >
                              {busyDeliveryId === d.id ? "Resetting…" : "Reset pickup code"}
                            </button>
                          </div>
                        )}
                        {d.failureReason && (
                          <span title={d.failureReason} style={{ display: "block", color: "#991b1b", fontSize: 12 }}>
                            Failure: {d.failureReason}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: number }) {
  return (
    <div style={cardStyle}>
      <span style={{ fontSize: 13, color: "var(--muted)" }}>{label}</span>
      <strong style={{ fontSize: 28, lineHeight: 1.15 }}>{value}</strong>
    </div>
  );
}

const cardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 20,
  display: "grid",
  gap: 6,
} as const;

const rowStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 14,
  padding: 18,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap" as const,
};

const selectStyle = {
  minHeight: 40,
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "6px 10px",
  background: "#fff",
  font: "inherit",
  fontSize: 13,
} as const;

const thStyle = {
  padding: "8px 10px",
  fontSize: 12,
  letterSpacing: "0.04em",
  textTransform: "uppercase" as const,
  color: "var(--muted)",
};

const tdStyle = { padding: "12px 10px", fontSize: 14 } as const;
