"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";
import type { DonorListingDto, EffectiveListingStatus } from "@/lib/services/listings";

const FILTERS: ReadonlyArray<{ key: "all" | EffectiveListingStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "available", label: "Available" },
  { key: "draft", label: "Draft" },
  { key: "claimed", label: "Claimed" },
  { key: "delivered", label: "Delivered" },
  { key: "expired", label: "Expired" },
];

const BADGE_COLORS: Record<EffectiveListingStatus, { bg: string; fg: string; label: string }> = {
  draft: { bg: "#f1f5f2", fg: "#475569", label: "Draft" },
  available: { bg: "#e7f4ea", fg: "#15803d", label: "Available" },
  claimed: { bg: "#fff1e6", fg: "#9a3412", label: "Claimed" },
  picked_up: { bg: "#e0f2fe", fg: "#0369a1", label: "Picked up" },
  delivered: { bg: "#dcfce7", fg: "#166534", label: "Delivered" },
  expired: { bg: "#fee2e2", fg: "#991b1b", label: "Expired" },
};

export function DonorListingsTable({ listings }: { listings: DonorListingDto[] }) {
  const [filter, setFilter] = useState<"all" | EffectiveListingStatus>("all");

  const stats = useMemo(() => {
    const active = listings.filter((item) => item.effectiveStatus === "available").length;
    const claimed = listings.filter((item) =>
      item.status === "claimed" || item.status === "picked_up",
    ).length;
    const deliveredServings = listings
      .filter((item) => item.status === "delivered")
      .reduce((sum, item) => sum + item.servings, 0);
    return { active, claimed, deliveredServings };
  }, [listings]);

  const visible = useMemo(() => {
    if (filter === "all") return listings;
    return listings.filter((item) => item.effectiveStatus === filter);
  }, [listings, filter]);

  return (
    <div style={{ display: "grid", gap: 24, marginTop: 28 }}>
      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <StatCard label="Active listings" value={stats.active} />
        <StatCard label="Claimed / in transit" value={stats.claimed} />
        <StatCard label="Servings delivered" value={stats.deliveredServings} />
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                style={{
                  minHeight: 34,
                  paddingInline: 14,
                  borderRadius: 999,
                  border: active ? "1px solid var(--green)" : "1px solid var(--border)",
                  background: active ? "var(--green)" : "#fff",
                  color: active ? "#fff" : "var(--ink)",
                  font: "inherit",
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <Link
          href="/dashboard/donor/listings/new"
          className="button"
          style={{ background: "var(--green)", color: "#fff" }}
        >
          + New listing
        </Link>
      </div>

      <section style={panelStyle}>
        {visible.length === 0 ? (
          <div style={{ paddingBlock: 28, textAlign: "center" }}>
            <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>
              {listings.length === 0 ? "No listings yet" : "No listings match this filter"}
            </h2>
            <p style={{ margin: "0 0 18px", color: "var(--muted)", fontSize: 14 }}>
              {listings.length === 0
                ? "Post your first surplus food listing so verified charities can claim it."
                : "Try selecting a different status filter above."}
            </p>
            {listings.length === 0 && (
              <Link
                href="/dashboard/donor/listings/new"
                className="button"
                style={{ background: "var(--green)", color: "#fff" }}
              >
                Post surplus food
              </Link>
            )}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                  <th style={thStyle}>Food</th>
                  <th style={thStyle}>Servings</th>
                  <th style={thStyle}>Expires (Dhaka)</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((item) => {
                  const badge = BADGE_COLORS[item.effectiveStatus];
                  const editable = item.status === "draft" || item.status === "available";
                  return (
                    <tr key={item.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={tdStyle}>
                        <div style={{ fontWeight: 600 }}>{item.title}</div>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>{item.category}</div>
                      </td>
                      <td style={tdStyle}>{item.servings}</td>
                      <td style={tdStyle}>{formatDhakaDateTime(item.expiresAt)}</td>
                      <td style={tdStyle}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            minHeight: 24,
                            paddingInline: 10,
                            borderRadius: 999,
                            background: badge.bg,
                            color: badge.fg,
                            fontSize: 12,
                            fontWeight: 600,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        {editable ? (
                          <Link
                            href={`/dashboard/donor/listings/${item.id}/edit`}
                            style={{ color: "var(--green)", fontWeight: 600, fontSize: 13 }}
                          >
                            Edit
                          </Link>
                        ) : (
                          <span style={{ color: "var(--muted)", fontSize: 13 }}>Locked</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div style={statCardStyle}>
      <span style={{ fontSize: 13, color: "var(--muted)" }}>{label}</span>
      <strong style={{ fontSize: 30, lineHeight: 1.1 }}>{value}</strong>
    </div>
  );
}

const statCardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 24,
  display: "grid",
  gap: 8,
} as const;

const panelStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 20,
} as const;

const thStyle = {
  padding: "10px 12px",
  fontSize: 12,
  letterSpacing: "0.04em",
  textTransform: "uppercase" as const,
  color: "var(--muted)",
};

const tdStyle = {
  padding: "14px 12px",
  fontSize: 14,
  verticalAlign: "middle" as const,
};
