"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

type Props = {
  mode: "login" | "register";
  initialRole?: string;
  nextPath?: string;
  googleSignInEnabled: boolean;
};
type PublicRole = "donor" | "charity" | "volunteer";

const PUBLIC_ROLES: readonly PublicRole[] = ["donor", "charity", "volunteer"];

function toPublicRole(value: string | undefined): PublicRole {
  return value && PUBLIC_ROLES.includes(value as PublicRole) ? (value as PublicRole) : "donor";
}

export function AuthForm({ mode, initialRole, nextPath, googleSignInEnabled }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<PublicRole>(() => toPublicRole(initialRole));
  const registering = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email"));
    const password = String(values.get("password"));
    let succeeded = false;
    let accountCreated = false;
    try {
      if (registering) {
        const result = await authClient.signUp.email({
            name: String(values.get("name")),
            email,
            password,
            role,
            phone: String(values.get("phone")),
            area: String(values.get("area")),
          });
        if (result.error) {
          setError(result.error.message ?? "We could not complete that request.");
          return;
        }
        accountCreated = true;

        const organization = role === "charity"
          ? {
              name: String(values.get("organizationName")),
              capacity: Number(values.get("capacity")),
              lat: Number(values.get("lat")),
              lng: Number(values.get("lng")),
              pickupLeadMinutes: 30,
            }
          : undefined;
        const onboardingResponse = await fetch("/api/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role,
            name: String(values.get("name")),
            phone: String(values.get("phone")),
            area: String(values.get("area")),
            organization,
          }),
        });
        if (!onboardingResponse.ok) {
          router.push("/onboarding");
          router.refresh();
          return;
        }
        router.push(`/dashboard/${role}`);
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(result.error.message ?? "We could not complete that request.");
          return;
        }
        router.push(nextPath ?? "/dashboard");
      }
      succeeded = true;
      router.refresh();
    } catch {
      if (accountCreated) {
        router.push("/onboarding");
        router.refresh();
      } else {
        setError("Network error. Please check your connection and try again.");
      }
    } finally {
      if (!succeeded) setBusy(false);
    }
  }

  async function signInWithGoogle() {
    if (!googleSignInEnabled) return;

    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/dashboard",
        ...(registering && {
          newUserCallbackURL: "/dashboard",
        }),
      });

      if (result.error) {
        setError(result.error.message ?? "We could not complete that request.");
        setBusy(false);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="page-container" style={{ paddingBlock: 72, maxWidth: 560 }}>
      <p style={{ color: "var(--green)", fontWeight: 700 }}>FoodBridge account</p>
      <h1 style={{ fontSize: 38, margin: "10px 0" }}>{registering ? "Join the bridge" : "Welcome back"}</h1>
      <p style={{ color: "var(--muted)", marginBottom: 28 }}>
        {registering ? "Create an account to help good food reach more people." : "Sign in to continue to your FoodBridge dashboard."}
      </p>
      <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
        <button
          type="button"
          onClick={signInWithGoogle}
          disabled={busy || !googleSignInEnabled}
          style={{
            ...inputStyle,
            minHeight: 46,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            color: "var(--ink)",
            fontWeight: 600,
            cursor: busy || !googleSignInEnabled ? "not-allowed" : "pointer",
            opacity: busy || !googleSignInEnabled ? 0.65 : 1,
          }}
        >
          <GoogleMark />
          {busy ? "Connecting…" : "Continue with Google"}
        </button>
        {!googleSignInEnabled && (
          <p style={{ color: "var(--muted)", fontSize: 13, margin: "-8px 0 0", textAlign: "center" }}>
            Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable Google sign-in.
          </p>
        )}
        <div
          aria-hidden="true"
          style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--muted)" }}
        >
          <span style={{ height: 1, flex: 1, background: "var(--border)" }} />
          <span>or</span>
          <span style={{ height: 1, flex: 1, background: "var(--border)" }} />
        </div>
        {registering && <label style={fieldStyle}>Name<input name="name" required maxLength={120} autoComplete="name" style={inputStyle} /></label>}
        <label style={fieldStyle}>Email<input name="email" required type="email" autoComplete="email" style={inputStyle} /></label>
        <label style={fieldStyle}>Password<input name="password" required type="password" minLength={8} autoComplete={registering ? "new-password" : "current-password"} style={inputStyle} /></label>
        {registering && (
          <>
            <label style={fieldStyle}>Phone
              <input name="phone" required maxLength={32} type="tel" autoComplete="tel" style={inputStyle} />
            </label>
            <label style={fieldStyle}>Area
              <input name="area" required maxLength={120} autoComplete="address-level2" style={inputStyle} />
            </label>
            <label style={fieldStyle}>I’m joining as
              <select
                name="role"
                value={role}
                onChange={(event) => setRole(toPublicRole(event.target.value))}
                style={inputStyle}
              >
                <option value="donor">Food donor</option>
                <option value="charity">Charity</option>
                <option value="volunteer">Volunteer</option>
              </select>
            </label>
            {role === "charity" && (
              <>
                <label style={fieldStyle}>Organization name
                  <input name="organizationName" required maxLength={160} style={inputStyle} />
                </label>
                <label style={fieldStyle}>Serving capacity
                  <input name="capacity" required type="number" min={1} max={10000} defaultValue={50} style={inputStyle} />
                </label>
                <div style={{ display: "grid", gap: 12, gridTemplateColumns: "1fr 1fr" }}>
                  <label style={fieldStyle}>Latitude
                    <input name="lat" required type="number" min={-90} max={90} step="any" defaultValue={23.76} style={inputStyle} />
                  </label>
                  <label style={fieldStyle}>Longitude
                    <input name="lng" required type="number" min={-180} max={180} step="any" defaultValue={90.39} style={inputStyle} />
                  </label>
                </div>
              </>
            )}
          </>
        )}
        {error && <p role="alert" style={{ color: "#b42318", margin: 0 }}>{error}</p>}
        <button type="submit" disabled={busy} className="join-button" style={{ border: 0, cursor: "pointer", minHeight: 46 }}>
          {busy ? "Please wait…" : registering ? "Create account" : "Log in"}
        </button>
      </form>
      <p style={{ marginTop: 20, color: "var(--muted)" }}>
        {registering ? "Already have an account? " : "New to FoodBridge? "}
        <Link href={registering ? "/login" : "/register"} style={{ color: "var(--green)", fontWeight: 700 }}>{registering ? "Log in" : "Create an account"}</Link>
      </p>
    </main>
  );
}

const fieldStyle = { display: "grid", gap: 7, fontWeight: 600 } as const;
const inputStyle = { width: "100%", minHeight: 44, border: "1px solid var(--border)", borderRadius: 9, padding: "9px 12px", background: "white", font: "inherit" } as const;

function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" width="20" height="20">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.9c4.45-4.11 7.14-10.16 7.14-17.55Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.62-5.9c-2.12 1.42-4.83 2.26-8.28 2.26-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}
