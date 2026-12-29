"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ExpiryCountdown } from "@/components/ui/expiry-countdown";
import { formatDhakaDateTime } from "@/lib/format-date";
import type { DonorListingDto, EffectiveListingStatus } from "@/lib/services/listings";

const FILTERS: ReadonlyArray<{ key: "all" | EffectiveListingStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "available", label: "Available" },
  { key: "draft", label: "Draft" },
  { key: "claimed", label: "Claimed" },
  { key: "picked_up", label: "Picked up" },
  { key: "delivered", label: "Delivered" },
  { key: "expired", label: "Expired" },
];

const BADGE_COLORS: Record<EffectiveListingStatus, { bg: string; fg: string; label: string }> = {
  draft: { bg: "#f1f5f2", fg: "#475569", label: "Draft" },
  available: { bg: "#e7f4ea", fg: "#15803d", label: "Available" },
  claimed: { bg: "#fff1e6", fg: "#9a3412", label: "Claimed" },
  picked_up: { bg: "#e0f2fe", fg: "#0369a1", label: "Picked up" },
  delivered: { bg: "#dcfce7", fg: "#166534", label: "Delivered" },
  cancelled: { bg: "#f1f5f2", fg: "#475569", label: "Cancelled" },
  expired: { bg: "#fee2e2", fg: "#991b1b", label: "Expired" },
};

export function DonorListingsTable({
  listings: initialListings,
  referenceNowMs,
}: {
  listings: DonorListingDto[];
  referenceNowMs: number;
}) {
  const [listings, setListings] = useState(initialListings);
  const [filter, setFilter] = useState<"all" | EffectiveListingStatus>("all");
  const [notification, setNotification] = useState("");
  const [pollError, setPollError] = useState("");
  const [cancelBusyId, setCancelBusyId] = useState<string | null>(null);
  const previousStatuses = useRef(new Map(initialListings.map((item) => [item.id, item.status])));

  async function cancelListing(listingId: string) {
    if (!window.confirm("Cancel this draft or available listing?")) return;
    setCancelBusyId(listingId);
    setPollError("");
    try {
      const response = await fetch(`/api/listings/${listingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "cancel" }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not cancel this listing.");
      setListings((current) => current.map((item) => item.id === listingId ? payload.listing : item));
      setNotification(`"${payload.listing.title || "Listing"}" was cancelled.`);
    } catch (reason) {
      setPollError(reason instanceof Error ? reason.message : "Could not cancel this listing.");
    } finally {
      setCancelBusyId(null);
    }
  }

  useEffect(() => {
    let active = true;
    let refreshing = false;
    let timer: number | undefined;
    async function refreshListings() {
      if (!active || document.hidden || refreshing) return;
      refreshing = true;
      try {
        const response = await fetch("/api/listings", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not refresh your listings.");
        if (!active) return;
        const nextListings = payload.listings as DonorListingDto[];
        const newlyClaimed = nextListings.find(
          (item) =>
            previousStatuses.current.get(item.id) === "available" &&
            (item.status === "claimed" || item.status === "picked_up"),
        );
        if (newlyClaimed) {
          setNotification(`A charity claimed "${newlyClaimed.title}". Share the pickup code with the assigned volunteer.`);
        }
        previousStatuses.current = new Map(nextListings.map((item) => [item.id, item.status]));
        setListings(nextListings);
        setPollError("");
      } catch (error) {
        if (active) {
          setPollError(error instanceof Error ? error.message : "Could not refresh your listings.");
        }
      } finally {
        refreshing = false;
      }
    }

    function stopPolling() {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    }

    function startPolling() {
      if (timer === undefined && !document.hidden) {
        timer = window.setInterval(() => void refreshListings(), 10_000);
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        stopPolling();
      } else {
        void refreshListings();
        startPolling();
      }
    }

    startPolling();
    void refreshListings();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const stats = useMemo(() => {
    const active = listings.filter((item) => item.effectiveStatus === "available").length;
    const claimed = listings.filter((item) =>
      item.status === "claimed" || item.status === "picked_up",
    ).length;
    const deliveredServings = listings
      .filter((item) => item.status === "delivered")
      .reduce((sum, item) => sum + item.deliveredServings, 0);
    return { active, claimed, deliveredServings };
  }, [listings]);

  const visible = useMemo(() => {
    if (filter === "all") return listings;
    return listings.filter((item) => item.effectiveStatus === filter);
  }, [listings, filter]);

  return (
    <div style={{ display: "grid", gap: 24, marginTop: 28 }}>
      {(notification || pollError) && (
        <p
          role={pollError ? "alert" : "status"}
          aria-live="polite"
          style={{
            margin: 0,
            padding: "12px 16px",
            borderRadius: 10,
            background: pollError ? "#fee2e2" : "#e7f4ea",
            color: pollError ? "#991b1b" : "var(--green)",
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          {pollError || notification}
        </p>
      )}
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
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 780 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                  <th style={thStyle}>Food</th>
                  <th style={thStyle}>Servings</th>
                  <th style={thStyle}>Expires (Dhaka)</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Pickup code</th>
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
                      <td style={tdStyle}>
                        <div>{item.expiresAt ? formatDhakaDateTime(item.expiresAt) : "Not set"}</div>
                        {item.effectiveStatus === "available" && item.expiresAt && (
                          <div style={{ marginTop: 4, fontSize: 12 }}>
                            <ExpiryCountdown expiresAt={item.expiresAt} referenceNowMs={referenceNowMs} />
                          </div>
                        )}
                      </td>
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
                        {item.pickupCode ? (
                          <span title="Share this code with the assigned volunteer in person">
                            <strong style={{ letterSpacing: "0.12em" }}>{item.pickupCode}</strong>
                            <span style={{ display: "block", maxWidth: 150, color: "var(--muted)", fontSize: 11 }}>
                              Share with volunteer
                            </span>
                          </span>
                        ) : item.status === "claimed" ? (
                          <span style={{ color: "var(--muted)", fontSize: 12 }}>Awaiting assignment</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td style={tdStyle}>
                        {editable ? (
                          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                            <Link
                              href={`/dashboard/donor/listings/${item.id}/edit`}
                              style={{ color: "var(--green)", fontWeight: 600, fontSize: 13 }}
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              disabled={cancelBusyId === item.id}
                              onClick={() => void cancelListing(item.id)}
                              style={{ border: 0, background: "transparent", color: "#991b1b", font: "inherit", fontSize: 13, cursor: "pointer" }}
                            >
                              {cancelBusyId === item.id ? "Cancelling…" : "Cancel"}
                            </button>
                          </div>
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
