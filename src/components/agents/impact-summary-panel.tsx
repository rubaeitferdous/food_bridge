"use client";

import { useState } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";

type SummaryResult = {
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  report: string;
  generatedAt: string;
};

export function ImpactSummaryPanel() {
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agents/impact-summary", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not create the impact summary.");
      setResult(payload as SummaryResult);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the impact summary.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={panelStyle}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 17 }}>Weekly impact summary</h2>
          <p style={{ margin: "5px 0 0", color: "var(--muted)", fontSize: 13 }}>
            A seven-day report based on verified platform totals.
          </p>
        </div>
        <button type="button" className="button button-white" disabled={busy} onClick={() => void generate()}>
          {busy ? "Preparing…" : "Generate report"}
        </button>
      </div>
      {error && <p role="alert" style={errorStyle}>{error}</p>}
      {result && (
        <div role="status" style={{ display: "grid", gap: 6 }}>
          <span style={modeStyle}>
            {result.mode === "live"
              ? `Live · ${result.provider ?? "AI"}${result.model ? ` / ${result.model}` : ""}`
              : "Fallback"}
            {" · "}{formatDhakaDateTime(result.generatedAt)}
          </span>
          <p style={{ margin: 0 }}>{result.report}</p>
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
