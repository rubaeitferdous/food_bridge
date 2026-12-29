"use client";

import { useEffect, useState } from "react";

export function ExpiryCountdown({
  expiresAt,
  referenceNowMs,
  durationMs,
}: {
  expiresAt?: string | number;
  referenceNowMs?: number;
  durationMs?: number;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const mountedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - mountedAt);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingMs =
    expiresAt !== undefined && referenceNowMs !== undefined
      ? new Date(expiresAt).getTime() - referenceNowMs - elapsedMs
      : (durationMs ?? 0) - elapsedMs;
  const hours = Math.floor(Math.max(remainingMs, 0) / 3_600_000);
  const minutes = Math.floor((Math.max(remainingMs, 0) % 3_600_000) / 60_000);
  const seconds = Math.floor((Math.max(remainingMs, 0) % 60_000) / 1000);
  const urgent = remainingMs <= 60 * 60 * 1000;
  const soon = remainingMs <= 4 * 60 * 60 * 1000;

  return (
    <span
      role="timer"
      aria-label={remainingMs <= 0 ? "Listing expired" : `${hours} hours ${minutes} minutes remaining`}
      style={{
        color: remainingMs <= 0 || urgent ? "#b42318" : soon ? "#9a3412" : "var(--green)",
        fontWeight: 700,
      }}
    >
      {remainingMs <= 0
        ? "Expired"
        : `${hours > 0 ? `${hours}h ` : ""}${minutes}m ${seconds}s left`}
    </span>
  );
}
