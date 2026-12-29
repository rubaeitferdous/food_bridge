"use client";

import { useState } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";

type BriefResult = {
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  generatedAt: string;
  brief: string;
  pickups: Array<{ id: string; title: string; pickupDeadline: string | null; status: string }>;
};

export function DeliveryBriefPanel() {
  const [result, setResult] = useState<BriefResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadBrief() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agents/delivery-brief", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not prepare today's brief.");
      setResult(payload as BriefResult);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not prepare today's brief.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={panelStyle}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Today&apos;s delivery brief</h2>
          <p style={{ margin: "5px 0 0", color: "var(--muted)", fontSize: 13 }}>
            Pickups are ordered by deadline; the brief uses only your assigned deliveries.
          </p>
        </div>
        <button type="button" className="button button-white" disabled={busy} onClick={() => void loadBrief()}>
          {busy ? "Preparing…" : "Prepare brief"}
        </button>
      </div>
      {error && <p role="alert" style={errorStyle}>{error}</p>}
      {result && (
        <div role="status" style={{ display: "grid", gap: 8 }}>
          <span style={modeStyle}>
            {result.mode === "live"
              ? `Live · ${result.provider ?? "AI"}${result.model ? ` / ${result.model}` : ""}`
              : "Fallback"}
            {" · "}{formatDhakaDateTime(result.generatedAt)}
          </span>
          <p style={{ margin: 0 }}>{result.brief}</p>
          {result.pickups.length > 0 && (
            <ol style={{ margin: 0, paddingLeft: 20 }}>
              {result.pickups.map((pickup) => (
                <li key={pickup.id}>
                  {pickup.pickupDeadline ? new Date(pickup.pickupDeadline).toLocaleTimeString("en-BD", {
                    timeZone: "Asia/Dhaka",
                    hour: "numeric",
                    minute: "2-digit",
                  }) : "Time not set"} — {pickup.title} ({pickup.status})
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}

const panelStyle = {
  display: "grid",
  gap: 12,
  padding: 20,
  border: "1px solid var(--border)",
  borderRadius: 16,
  background: "#fff",
} as const;
const modeStyle = { color: "var(--green)", fontSize: 12, fontWeight: 700 } as const;
const errorStyle = { margin: 0, color: "#b42318", fontSize: 13, fontWeight: 600 } as const;
