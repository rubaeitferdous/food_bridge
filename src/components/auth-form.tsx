"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";

type Props = { mode: "login" | "register" };

export function AuthForm({ mode }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const registering = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email"));
    const password = String(values.get("password"));
    const result = registering
      ? await authClient.signUp.email({
          name: String(values.get("name")),
          email,
          password,
          role: String(values.get("role")),
        })
      : await authClient.signIn.email({ email, password });

    if (result.error) {
      setError(result.error.message ?? "We could not complete that request.");
      setBusy(false);
      return;
    }

    if (registering) {
      const role = String(values.get("role"));
      router.push(`/dashboard/${role}`);
    } else {
      router.push("/dashboard");
    }
    router.refresh();
  }

  return (
    <main className="page-container" style={{ paddingBlock: 72, maxWidth: 560 }}>
      <p style={{ color: "var(--green)", fontWeight: 700 }}>FoodBridge account</p>
      <h1 style={{ fontSize: 38, margin: "10px 0" }}>{registering ? "Join the bridge" : "Welcome back"}</h1>
      <p style={{ color: "var(--muted)", marginBottom: 28 }}>
        {registering ? "Create an account to help good food reach more people." : "Sign in to continue to your FoodBridge dashboard."}
      </p>
      <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
        {registering && <label style={fieldStyle}>Name<input name="name" required maxLength={120} autoComplete="name" style={inputStyle} /></label>}
        <label style={fieldStyle}>Email<input name="email" required type="email" autoComplete="email" style={inputStyle} /></label>
        <label style={fieldStyle}>Password<input name="password" required type="password" minLength={8} autoComplete={registering ? "new-password" : "current-password"} style={inputStyle} /></label>
        {registering && (
          <label style={fieldStyle}>I’m joining as
            <select name="role" defaultValue="donor" style={inputStyle}>
              <option value="donor">Food donor</option>
              <option value="charity">Charity</option>
              <option value="volunteer">Volunteer</option>
            </select>
          </label>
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
