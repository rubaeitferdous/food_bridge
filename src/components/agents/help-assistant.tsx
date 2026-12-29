"use client";

import { useState, type FormEvent } from "react";
import { formatDhakaDateTime } from "@/lib/format-date";

type HelpAnswer = {
  answer: string;
  source: string;
  mode: "live" | "fallback";
  provider?: string;
  model?: string;
  generatedAt: string;
};

export function HelpAssistant() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<HelpAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setAnswer(null);
    try {
      const response = await fetch("/api/agents/help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not answer that question.");
      setAnswer(payload as HelpAnswer);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not answer that question.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={panelStyle}>
      <h2 style={{ margin: 0, fontSize: 17 }}>FoodBridge help assistant</h2>
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
        Answers come only from the FoodBridge help FAQ.
      </p>
      <form onSubmit={submit} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          required
          maxLength={500}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask about posting, claiming, or pickup"
          style={{ ...inputStyle, flex: "1 1 220px" }}
        />
        <button type="submit" disabled={busy} className="button" style={buttonStyle}>
          {busy ? "Searching…" : "Ask"}
        </button>
      </form>
      {error && <p role="alert" style={errorStyle}>{error}</p>}
      {answer && (
        <div role="status" style={{ display: "grid", gap: 4 }}>
          <p style={{ margin: 0 }}>{answer.answer}</p>
          <small style={{ color: "var(--muted)" }}>
            From: {answer.source} · {answer.mode === "fallback"
              ? "Fallback"
              : `Live · ${answer.provider ?? "AI"}${answer.model ? ` / ${answer.model}` : ""}`}
            {" · "}{formatDhakaDateTime(answer.generatedAt)}
          </small>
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
const inputStyle = {
  minHeight: 44,
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "9px 12px",
  background: "#fff",
  font: "inherit",
} as const;
const buttonStyle = { background: "var(--green)", color: "#fff", border: 0 } as const;
const errorStyle = { margin: 0, color: "#b42318", fontSize: 13, fontWeight: 600 } as const;
