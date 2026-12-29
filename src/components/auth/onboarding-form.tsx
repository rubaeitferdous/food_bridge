"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/models/user";

type Props = {
  currentRole: UserRole | null;
  name: string;
  phone: string;
  area: string;
  hasOrganization: boolean;
};

const roles = ["donor", "charity", "volunteer"] as const;
type PublicRole = (typeof roles)[number];

export function OnboardingForm({ currentRole, name: initialName, phone: initialPhone, area: initialArea, hasOrganization }: Props) {
  const router = useRouter();
  const [role, setRole] = useState<PublicRole>(currentRole && roles.includes(currentRole as PublicRole) ? currentRole as PublicRole : "donor");
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [area, setArea] = useState(initialArea);
  const [organizationName, setOrganizationName] = useState("");
  const [capacity, setCapacity] = useState("50");
  const [lat, setLat] = useState("23.76");
  const [lng, setLng] = useState("90.39");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          name,
          phone,
          area,
          ...(role === "charity" && !hasOrganization && {
            organization: {
              name: organizationName,
              capacity: Number(capacity),
              lat: Number(lat),
              lng: Number(lng),
              pickupLeadMinutes: 30,
            },
          }),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Could not save your profile.");
        return;
      }
      router.replace(`/dashboard/${payload.role}`);
      router.refresh();
    } catch {
      setError("Network error while saving your profile. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-container" style={{ maxWidth: 620, paddingBlock: 64 }}>
      <p style={{ color: "var(--green)", fontWeight: 700 }}>Finish setting up your account</p>
      <h1 style={{ margin: "8px 0 12px", fontSize: 36 }}>Welcome to FoodBridge</h1>
      <p style={{ margin: "0 0 24px", color: "var(--muted)" }}>
        Add your role and contact details before using dashboard features.
      </p>
      <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
        <label style={fieldStyle}>I’m joining as
          <select
            value={role}
            onChange={(event) => setRole(event.target.value as PublicRole)}
            disabled={Boolean(currentRole)}
            required
            style={inputStyle}
          >
            <option value="donor">Food donor</option>
            <option value="charity">Charity</option>
            <option value="volunteer">Volunteer</option>
          </select>
        </label>
        <label style={fieldStyle}>Name
          <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} style={inputStyle} />
        </label>
        <label style={fieldStyle}>Phone
          <input value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={32} autoComplete="tel" style={inputStyle} />
        </label>
        <label style={fieldStyle}>Area
          <input value={area} onChange={(event) => setArea(event.target.value)} required maxLength={120} autoComplete="address-level2" style={inputStyle} />
        </label>
        {role === "charity" && !hasOrganization && (
          <>
            <label style={fieldStyle}>Charity organization name
              <input value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} required maxLength={160} style={inputStyle} />
            </label>
            <label style={fieldStyle}>Serving capacity
              <input value={capacity} onChange={(event) => setCapacity(event.target.value)} required type="number" min={1} max={10000} style={inputStyle} />
            </label>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
              <label style={fieldStyle}>Organization latitude
                <input value={lat} onChange={(event) => setLat(event.target.value)} required type="number" min={-90} max={90} step="any" style={inputStyle} />
              </label>
              <label style={fieldStyle}>Organization longitude
                <input value={lng} onChange={(event) => setLng(event.target.value)} required type="number" min={-180} max={180} step="any" style={inputStyle} />
              </label>
            </div>
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 13 }}>
              Your organization starts unverified. An admin must approve it before it can claim food.
            </p>
          </>
        )}
        {error && <p role="alert" style={{ margin: 0, color: "#b42318" }}>{error}</p>}
        <button type="submit" disabled={busy} className="join-button" style={{ border: 0, minHeight: 46 }}>
          {busy ? "Saving…" : "Complete setup"}
        </button>
      </form>
    </main>
  );
}

const fieldStyle = { display: "grid", gap: 7, fontWeight: 600 } as const;
const inputStyle = { width: "100%", minHeight: 44, border: "1px solid var(--border)", borderRadius: 9, padding: "9px 12px", background: "white", font: "inherit" } as const;
