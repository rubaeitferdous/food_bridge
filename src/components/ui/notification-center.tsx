"use client";

import { useEffect, useState } from "react";

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let refreshing = false;

    async function refresh() {
      if (!active || document.hidden || refreshing) return;
      refreshing = true;
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load notifications.");
        if (!active) return;
        setNotifications(payload.notifications as NotificationItem[]);
        setUnreadCount(payload.unreadCount as number);
        setError("");
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not load notifications.");
        }
      } finally {
        refreshing = false;
      }
    }

    function stop() {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    }

    function start() {
      if (timer === undefined && !document.hidden) {
        timer = window.setInterval(() => void refresh(), 10_000);
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        stop();
      } else {
        void refresh();
        start();
      }
    }

    void refresh();
    start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  async function markAllRead() {
    setError("");
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not mark notifications read.");
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, readAt })));
      setUnreadCount(0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not mark notifications read.");
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls="notification-center"
        onClick={() => setOpen((value) => !value)}
        style={buttonStyle}
      >
        Alerts{unreadCount > 0 ? ` (${unreadCount})` : ""}
      </button>
      {open && (
        <section id="notification-center" aria-label="Notifications" style={panelStyle}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
            <strong>Notifications</strong>
            <button type="button" onClick={() => void markAllRead()} disabled={unreadCount === 0} style={smallButtonStyle}>
              Mark all read
            </button>
          </div>
          {error && <p role="alert" style={errorStyle}>{error}</p>}
          {notifications.length === 0 ? (
            <p style={emptyStyle}>You have no notifications.</p>
          ) : (
            <ul style={listStyle}>
              {notifications.map((item) => (
                <li key={item.id} style={{ ...itemStyle, background: item.readAt ? "#fff" : "#f0fdf4" }}>
                  <strong style={{ display: "block", fontSize: 13 }}>{item.title}</strong>
                  <span style={{ display: "block", fontSize: 12, marginTop: 3 }}>{item.message}</span>
                  <time dateTime={item.createdAt} style={{ display: "block", fontSize: 11, marginTop: 5, color: "var(--muted)" }}>
                    {new Date(item.createdAt).toLocaleString("en-BD", { timeZone: "Asia/Dhaka" })}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

const buttonStyle = { border: 0, background: "transparent", color: "inherit", font: "inherit", cursor: "pointer" } as const;
const panelStyle = {
  position: "absolute",
  zIndex: 50,
  right: 0,
  top: "calc(100% + 10px)",
  width: "min(360px, calc(100vw - 32px))",
  maxHeight: 420,
  overflow: "auto",
  padding: 14,
  display: "grid",
  gap: 10,
  border: "1px solid var(--border)",
  borderRadius: 12,
  background: "#fff",
  boxShadow: "0 12px 30px rgba(0,0,0,.12)",
} as const;
const smallButtonStyle = { border: 0, background: "transparent", color: "var(--green)", font: "inherit", fontSize: 12, cursor: "pointer" } as const;
const listStyle = { listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 } as const;
const itemStyle = { border: "1px solid var(--border)", borderRadius: 8, padding: 10 } as const;
const emptyStyle = { margin: 0, color: "var(--muted)", fontSize: 13 } as const;
const errorStyle = { margin: 0, color: "#991b1b", fontSize: 12 } as const;
