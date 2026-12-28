"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";
import type { DeliverySummaryDto } from "@/lib/services/deliveries";

type FilterKey = "active" | "completed" | "all";

export function VolunteerDeliveriesPanel({
  initialDeliveries,
}: {
  initialDeliveries: DeliverySummaryDto[];
}) {
  const router = useRouter();
  const [deliveries, setDeliveries] = useState(initialDeliveries);
  const [filter, setFilter] = useState<FilterKey>("active");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const visible = useMemo(() => {
    if (filter === "all") return deliveries;
    if (filter === "completed") return deliveries.filter((d) => d.status === "delivered");
    return deliveries.filter((d) => d.status !== "delivered");
  }, [deliveries, filter]);

  async function advance(delivery: DeliverySummaryDto, nextStatus: "picked_up" | "delivered") {
    setBusyId(delivery.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/deliveries/${delivery.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "delivered" ? { deliveredServings: delivery.listingServings } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setNotice({ type: "error", text: payload.error ?? "Could not update delivery status." });
        return;
      }
      setDeliveries((current) =>
        current.map((item) => (item.id === delivery.id ? payload.delivery : item)),
      );
      setNotice({
        type: "success",
        text:
          nextStatus === "picked_up"
            ? `Marked "${delivery.listingTitle}" as picked up.`
            : `Marked "${delivery.listingTitle}" as delivered (${payload.delivery.deliveredServings} servings).`,
      });
      router.refresh();
    } catch {
      setNotice({ type: "error", text: "Network error. Please try again." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 20, marginTop: 24 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {(
          [
            { key: "active", label: "Active" },
            { key: "completed", label: "Completed" },
            { key: "all", label: "All" },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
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
              {tab.label}
            </button>
          );
        })}
      </div>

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

      {visible.length === 0 ? (
        <section style={{ ...cardStyle, textAlign: "center", paddingBlock: 32 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>
            {deliveries.length === 0 ? "No deliveries assigned yet" : "No deliveries in this view"}
          </h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
            {deliveries.length === 0
              ? "When an admin assigns you a claimed pickup, it will appear here."
              : "Switch tabs above to view other deliveries."}
          </p>
        </section>
      ) : (
        visible.map((delivery) => (
          <article key={delivery.id} style={rowCardStyle}>
            <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {delivery.listingTitle} · {delivery.listingServings} servings
              </h2>
              <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
                Deliver to <strong style={{ color: "var(--ink)" }}>{delivery.charityName}</strong>
                {delivery.pickupDeadline
                  ? ` · Pickup by ${formatDhakaDateTime(delivery.pickupDeadline)}`
                  : ""}
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                <StepPill label="Claimed" done />
                <StepPill label="Assigned" done />
                <StepPill
                  label="Picked up"
                  done={delivery.status === "picked_up" || delivery.status === "delivered"}
                />
                <StepPill label="Delivered" done={delivery.status === "delivered"} />
              </div>
            </div>

            <div>
              {delivery.status === "assigned" && (
                <button
                  type="button"
                  disabled={busyId === delivery.id}
                  onClick={() => void advance(delivery, "picked_up")}
                  className="button"
                  style={{
                    background: "var(--green)",
                    color: "#fff",
                    border: 0,
                    cursor: busyId === delivery.id ? "not-allowed" : "pointer",
                  }}
                >
                  {busyId === delivery.id ? "Updating…" : "Mark picked up"}
                </button>
              )}
              {delivery.status === "picked_up" && (
                <button
                  type="button"
                  disabled={busyId === delivery.id}
                  onClick={() => void advance(delivery, "delivered")}
                  className="button"
                  style={{
                    background: "#ea580c",
                    color: "#fff",
                    border: 0,
                    cursor: busyId === delivery.id ? "not-allowed" : "pointer",
                  }}
                >
                  {busyId === delivery.id ? "Updating…" : "Mark delivered"}
                </button>
              )}
              {delivery.status === "delivered" && (
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    minHeight: 34,
                    paddingInline: 14,
                    borderRadius: 999,
                    background: "#dcfce7",
                    color: "#166534",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  Delivered ({delivery.deliveredServings})
                </span>
              )}
            </div>
          </article>
        ))
      )}
    </div>
  );
}

function StepPill({ label, done }: { label: string; done: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        minHeight: 26,
        paddingInline: 10,
        borderRadius: 999,
        background: done ? "#e7f4ea" : "#f1f5f2",
        color: done ? "var(--green)" : "var(--muted)",
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {done ? `✓ ${label}` : label}
    </span>
  );
}

const cardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 24,
} as const;

const rowCardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 22,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 20,
  flexWrap: "wrap" as const,
};
