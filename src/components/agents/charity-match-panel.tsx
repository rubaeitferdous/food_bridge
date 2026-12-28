"use client";

import { useState } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";

type MatchResponse = {
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  generatedAt: string;
  summary: string;
  explanations: Array<{ text: string; evidenceIds: string[] }>;
  matches: Array<{
    evidenceId: string;
    charityId: string;
    name: string;
    distanceKm: number;
    capacity: number;
    pickupLeadMinutes: number;
  }>;
  evidence: Array<{ id: string; text: string }>;
  notice?: string;
};

export function CharityMatchPanel({
  listingId,
  listingTitle,
}: {
  listingId: string;
  listingTitle: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<MatchResponse | null>(null);

  async function findMatches() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/agents/charity-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not find matches.");
        return;
      }
      setResult(data as MatchResponse);
    } catch {
      setError("Network error while checking matches.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={panelStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 16 }}>Why this match</h3>
          <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--muted)" }}>
            Verified charity match check for {listingTitle}
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void findMatches()}
          className="button button-white"
          style={{ minHeight: 34, fontSize: 13, cursor: busy ? "not-allowed" : "pointer" }}
        >
          {busy ? "Finding…" : result ? "Refresh matches" : "Find matches"}
        </button>
      </div>

      {error && (
        <p role="alert" style={{ margin: 0, color: "#b42318", fontSize: 13, fontWeight: 600 }}>
          {error}
        </p>
      )}

      {result && (
        <div style={{ display: "grid", gap: 10, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                minHeight: 23,
                paddingInline: 10,
                borderRadius: 999,
                background: result.mode === "live" ? "#dcfce7" : "#f1f5f2",
                color: result.mode === "live" ? "#166534" : "#475569",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {result.mode === "live"
                ? `Live · ${result.provider ?? "AI"} (${result.model ?? "model"})`
                : "Fallback · verified data"}
            </span>
            <span style={{ fontSize: 12, color: "var(--muted)" }}>
              {formatDhakaDateTime(result.generatedAt)}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>{result.summary}</p>
          {result.notice && (
            <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>{result.notice}</p>
          )}

          {result.explanations.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 13 }}>
              {result.explanations.map((item, idx) => (
                <li key={idx}>
                  {item.text}{" "}
                  <span style={{ color: "var(--muted)", fontSize: 12 }}>
                    [{item.evidenceIds.join(", ")}]
                  </span>
                </li>
              ))}
            </ul>
          )}

          <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
            Suggestions never auto-claim. Claiming always runs the server-side expiry and verification check.
          </p>
        </div>
      )}
    </div>
  );
}

const panelStyle = {
  background: "#f8faf8",
  border: "1px solid var(--border)",
  borderRadius: 12,
  padding: 14,
  display: "grid",
  gap: 10,
  width: "100%",
} as const;
