"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { CharityMatchPanel } from "@/components/agents/charity-match-panel";
import { formatDhakaDateTime } from "@/lib/format-date";
import type { AvailableListingDto, CharityOrganizationDto } from "@/lib/services/claims";

type Props = {
  initialOrg: CharityOrganizationDto | null;
  initialListings: AvailableListingDto[];
  initialClaims: AvailableListingDto[];
  referenceNowMs: number;
};

const FILTERS = ["All food", "Expiring soon", "Prepared meal", "Bakery", "Produce", "Packaged"] as const;
type FilterKey = (typeof FILTERS)[number];

export function CharityBrowsePanel({ initialOrg, initialListings, initialClaims, referenceNowMs }: Props) {
  const router = useRouter();
  const [organization, setOrganization] = useState(initialOrg);
  const [listings, setListings] = useState(initialListings);
  const [claims, setClaims] = useState(initialClaims);
  const [filter, setFilter] = useState<FilterKey>("All food");
  const [sortBy, setSortBy] = useState<"nearest" | "expiring">("expiring");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [orgBusy, setOrgBusy] = useState(false);

  const visibleListings = useMemo(() => {
    const soonThreshold = referenceNowMs + 4 * 60 * 60 * 1000;

    const filtered = listings.filter((item) => {
      if (filter === "All food") return true;
      if (filter === "Expiring soon") return new Date(item.expiresAt).getTime() <= soonThreshold;
      return item.category === filter;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "nearest" && a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
    });
  }, [listings, filter, sortBy, referenceNowMs]);

  async function handleClaim(listingId: string) {
    setBusyId(listingId);
    setNotice(null);
    try {
      const response = await fetch(`/api/listings/${listingId}/claim`, {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) {
        setNotice({ type: "error", text: payload.error ?? "Could not claim this listing." });
        if (response.status === 409) {
          setListings((current) => current.filter((item) => item.id !== listingId));
        }
        return;
      }
      setListings((current) => current.filter((item) => item.id !== listingId));
      setClaims((current) => [payload.listing, ...current]);
      setNotice({ type: "success", text: `Claimed "${payload.listing.title}".` });
      router.refresh();
    } catch {
      setNotice({ type: "error", text: "Network error while claiming. Please try again." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRegisterOrg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOrgBusy(true);
    setNotice(null);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: String(form.get("name") ?? ""),
          capacity: Number(form.get("capacity") ?? 0),
          pickupLeadMinutes: Number(form.get("pickupLeadMinutes") ?? 30),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setNotice({ type: "error", text: payload.error ?? "Could not register organization." });
        return;
      }
      setOrganization(payload.organization);
      setNotice({
        type: "success",
        text: "Organization submitted! An admin must verify it before you can claim food.",
      });
      router.refresh();
    } catch {
      setNotice({ type: "error", text: "Network error. Please try again." });
    } finally {
      setOrgBusy(false);
    }
  }

  const canClaim = Boolean(organization?.verified);

  return (
    <div style={{ display: "grid", gap: 24, marginTop: 24 }}>
      {!organization && (
        <section style={{ ...cardStyle, borderColor: "#f5c299", background: "#fffaf5" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>Register your charity organization</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
            Link your organization profile to request admin verification and claim available food.
          </p>
          <form
            onSubmit={handleRegisterOrg}
            style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}
          >
            <label style={fieldStyle}>
              Organization name
              <input name="name" required maxLength={160} placeholder="Community Hope Kitchen" style={inputStyle} />
            </label>
            <label style={fieldStyle}>
              Capacity (servings)
              <input name="capacity" type="number" min={1} max={10000} defaultValue={40} required style={inputStyle} />
            </label>
            <label style={fieldStyle}>
              Pickup lead (minutes)
              <input name="pickupLeadMinutes" type="number" min={0} max={1440} defaultValue={30} required style={inputStyle} />
            </label>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <button
                type="submit"
                disabled={orgBusy}
                className="button"
                style={{ background: "var(--green)", color: "#fff", border: 0, width: "100%", cursor: "pointer" }}
              >
                {orgBusy ? "Submitting…" : "Submit for verification"}
              </button>
            </div>
          </form>
        </section>
      )}

      {organization && !organization.verified && (
        <div
          role="status"
          style={{
            background: "#fff1e6",
            border: "1px solid #f5c299",
            color: "#9a3412",
            borderRadius: 12,
            padding: "14px 18px",
            fontSize: 14,
            fontWeight: 500,
          }}
        >
          <strong>{organization.name}</strong> is pending admin verification. You can browse available food,
          but claiming is enabled only after verification.
        </div>
      )}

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

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {FILTERS.map((key) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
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
                {key}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSortBy((prev) => (prev === "expiring" ? "nearest" : "expiring"))}
          className="button button-white"
          style={{ minHeight: 34, fontSize: 13, cursor: "pointer" }}
        >
          Sort: {sortBy === "nearest" ? "nearest" : "expiring soon"}
        </button>
      </div>

      <section style={{ display: "grid", gap: 14 }}>
        {visibleListings.length === 0 ? (
          <div style={{ ...cardStyle, textAlign: "center", paddingBlock: 36 }}>
            <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>No unexpired food available</h2>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              Only available listings with a future expiry appear here. Check back soon.
            </p>
          </div>
        ) : (
          visibleListings.map((item) => {
            const overCapacity = organization ? item.servings > organization.capacity : false;
            const disabled = !canClaim || overCapacity || busyId === item.id;
            return (
              <article key={item.id} style={listingCardStyle}>
                <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                  <h2 style={{ margin: 0, fontSize: 18 }}>{item.title}</h2>
                  <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
                    {item.servings} servings
                    {item.distanceKm !== null ? ` · ${item.distanceKm} km` : ""}
                    {` · expires ${formatDhakaDateTime(item.expiresAt)}`}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                    <span style={availablePillStyle}>Available</span>
                    <span style={metaPillStyle}>{item.category}</span>
                    {overCapacity && (
                      <span style={{ ...metaPillStyle, background: "#fee2e2", color: "#991b1b" }}>
                        Exceeds capacity ({organization?.capacity})
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleClaim(item.id)}
                  className="button"
                  style={{
                    background: disabled ? "#d1d5db" : "var(--green)",
                    color: disabled ? "#4b5563" : "#fff",
                    border: 0,
                    cursor: disabled ? "not-allowed" : "pointer",
                    minWidth: 96,
                  }}
                >
                  {busyId === item.id ? "Claiming…" : "Claim"}
                </button>
                <CharityMatchPanel listingId={item.id} listingTitle={item.title} />
              </article>
            );
          })
        )}
      </section>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <section style={cardStyle}>
          <h2 style={{ margin: 0, fontSize: 17 }}>My claims</h2>
          {claims.length === 0 ? (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              No claims yet. Claimed listings will appear here.
            </p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8, fontSize: 14 }}>
              {claims.map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong> ({item.servings} servings) ·{" "}
                  <span style={{ color: "var(--muted)" }}>{item.status}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section style={cardStyle}>
          <h2 style={{ margin: 0, fontSize: 17 }}>Organization capacity</h2>
          {organization ? (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8, fontSize: 14, color: "var(--muted)" }}>
              <li>
                Organization: <strong style={{ color: "var(--ink)" }}>{organization.name}</strong>
              </li>
              <li>
                Verified status:{" "}
                <strong style={{ color: organization.verified ? "var(--green)" : "#9a3412" }}>
                  {organization.verified ? "Active (verified)" : "Pending review"}
                </strong>
              </li>
              <li>
                Capacity: <strong style={{ color: "var(--ink)" }}>{organization.capacity} servings</strong>
              </li>
              <li>
                Pickup lead time:{" "}
                <strong style={{ color: "var(--ink)" }}>{organization.pickupLeadMinutes} minutes</strong>
              </li>
            </ul>
          ) : (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              No organization linked yet.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

const cardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 22,
  display: "grid",
  gap: 12,
} as const;

const listingCardStyle = {
  background: "#fff",
  border: "1px solid var(--border)",
  borderRadius: 16,
  padding: 20,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 16,
  flexWrap: "wrap" as const,
};

const availablePillStyle = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 23,
  paddingInline: 10,
  borderRadius: 999,
  background: "#e7f4ea",
  color: "var(--green)",
  fontSize: 12,
  fontWeight: 600,
} as const;

const metaPillStyle = {
  display: "inline-flex",
  alignItems: "center",
  minHeight: 23,
  paddingInline: 10,
  borderRadius: 999,
  background: "#f1f5f2",
  color: "#475569",
  fontSize: 12,
  fontWeight: 600,
} as const;

const fieldStyle = { display: "grid", gap: 6, fontSize: 13, fontWeight: 600 } as const;
const inputStyle = {
  width: "100%",
  minHeight: 40,
  border: "1px solid var(--border)",
  borderRadius: 9,
  padding: "8px 12px",
  background: "#fff",
  font: "inherit",
} as const;
