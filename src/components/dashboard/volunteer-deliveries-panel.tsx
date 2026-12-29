"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DeliveryBriefPanel } from "@/components/agents/delivery-brief-panel";
import { FoodMap } from "@/components/maps/food-map";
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
  const [pickupCodes, setPickupCodes] = useState<Record<string, string>>({});
  const [failureReasons, setFailureReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);

  const visible = useMemo(() => {
    if (filter === "all") return deliveries;
    if (filter === "completed") return deliveries.filter((d) => d.status === "delivered");
    return deliveries.filter((d) => d.status !== "delivered");
  }, [deliveries, filter]);

  async function advance(
    delivery: DeliverySummaryDto,
    nextStatus: "picked_up" | "delivered" | "failed",
  ) {
    setBusyId(delivery.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/deliveries/${delivery.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "picked_up" ? { pickupCode: pickupCodes[delivery.id] ?? "" } : {}),
          ...(nextStatus === "delivered" ? { deliveredServings: delivery.listingServings } : {}),
          ...(nextStatus === "failed" ? { failureReason: failureReasons[delivery.id] ?? "" } : {}),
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
      if (nextStatus === "picked_up") {
        setPickupCodes((current) => ({ ...current, [delivery.id]: "" }));
      }
      setNotice({
        type: "success",
        text:
          nextStatus === "picked_up"
            ? `Marked "${delivery.listingTitle}" as picked up.`
            : nextStatus === "delivered"
              ? `Marked "${delivery.listingTitle}" as delivered (${payload.delivery.deliveredServings} servings).`
              : `Reported "${delivery.listingTitle}" as a failed delivery.`,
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
      <DeliveryBriefPanel />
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
              {delivery.pickupAddress && (
                <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
                  Pickup address: <strong style={{ color: "var(--ink)" }}>{delivery.pickupAddress}</strong>
                </p>
              )}
              {delivery.failureReason && (
                <p role="alert" style={{ margin: 0, color: "#991b1b", fontSize: 13 }}>
                  Failure reason: {delivery.failureReason}
                </p>
              )}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                <StepPill label="Claimed" done when={delivery.claimedAt} />
                <StepPill label="Assigned" done when={delivery.assignedAt} />
                <StepPill
                  label="Picked up"
                  done={delivery.status === "picked_up" || delivery.status === "delivered"}
                  when={delivery.pickedUpAt ?? undefined}
                />
                <StepPill
                  label="Delivered"
                  done={delivery.status === "delivered"}
                  when={delivery.deliveredAt ?? undefined}
                />
                {delivery.status === "failed" && <StepPill label="Failed" done />}
              </div>
            </div>

            <div>
              {delivery.status === "assigned" && (
                <div style={{ display: "grid", gap: 8 }}>
                  <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                    Pickup code from donor
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={4}
                      value={pickupCodes[delivery.id] ?? ""}
                      onChange={(event) =>
                        setPickupCodes((current) => ({
                          ...current,
                          [delivery.id]: event.target.value.replace(/\D/g, "").slice(0, 4),
                        }))
                      }
                      style={codeInputStyle}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyId === delivery.id || (pickupCodes[delivery.id] ?? "").length !== 4}
                    onClick={() => void advance(delivery, "picked_up")}
                    className="button"
                    style={{
                      background: "var(--green)",
                      color: "#fff",
                      border: 0,
                      cursor:
                        busyId === delivery.id || (pickupCodes[delivery.id] ?? "").length !== 4
                          ? "not-allowed"
                          : "pointer",
                    }}
                  >
                    {busyId === delivery.id ? "Updating…" : "Confirm pickup"}
                  </button>
                </div>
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
              {(delivery.status === "assigned" || delivery.status === "picked_up") && (
                <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                  <label style={{ display: "grid", gap: 5, fontSize: 12, fontWeight: 600 }}>
                    Report a failed delivery
                    <textarea
                      value={failureReasons[delivery.id] ?? ""}
                      maxLength={500}
                      onChange={(event) =>
                        setFailureReasons((current) => ({
                          ...current,
                          [delivery.id]: event.target.value,
                        }))
                      }
                      rows={2}
                      style={{ ...codeInputStyle, resize: "vertical" }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyId === delivery.id || !(failureReasons[delivery.id] ?? "").trim()}
                    onClick={() => void advance(delivery, "failed")}
                    className="button"
                    style={{ background: "#991b1b", color: "#fff", border: 0 }}
                  >
                    Report failure
                  </button>
                </div>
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
            {delivery.pickupLat !== null &&
              delivery.pickupLng !== null &&
              delivery.charityLat !== null &&
              delivery.charityLng !== null && (
                <div style={{ flexBasis: "100%" }}>
                  <FoodMap
                    route
                    center={[delivery.pickupLat, delivery.pickupLng]}
                    points={[
                      {
                        id: `${delivery.id}-pickup`,
                        title: "Pickup",
                        lat: delivery.pickupLat,
                        lng: delivery.pickupLng,
                        detail: delivery.listingTitle,
                      },
                      {
                        id: `${delivery.id}-dropoff`,
                        title: delivery.charityName,
                        lat: delivery.charityLat,
                        lng: delivery.charityLng,
                        detail: "Delivery destination",
                      },
                    ]}
                  />
                </div>
              )}
          </article>
        ))
      )}
    </div>
  );
}

function StepPill({ label, done, when }: { label: string; done: boolean; when?: string }) {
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
      {done ? `✓ ${label}${when ? ` · ${formatDhakaDateTime(when)}` : ""}` : label}
    </span>
  );
}

const cardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 24,
} as const;

const codeInputStyle = {
  minHeight: 40,
  width: 150,
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "8px 10px",
  background: "#fff",
  font: "inherit",
  letterSpacing: "0.12em",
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
