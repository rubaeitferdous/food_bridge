"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { NotificationCenter } from "@/components/ui/notification-center";

export function NavAuthLinks() {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (isPending) {
    return (
      <>
        <Link href="/login">Log in</Link>
        <Link className="join-button" href="/register">Join FoodBridge</Link>
      </>
    );
  }

  if (session?.user) {
    const dashboardHref =
      session.user.role === "admin" ||
      session.user.role === "donor" ||
      session.user.role === "charity" ||
      session.user.role === "volunteer"
        ? `/dashboard/${session.user.role}`
        : "/dashboard";

    return (
      <>
        <NotificationCenter />
        <Link href={dashboardHref}>Dashboard</Link>
        <button
          type="button"
          className="nav-signout-button"
          disabled={signingOut}
          onClick={() => void handleSignOut()}
        >
          {signingOut ? "Signing out…" : "Sign out"}
        </button>
      </>
    );
  }

  return (
    <>
      <Link href="/login">Log in</Link>
      <Link className="join-button" href="/register">Join FoodBridge</Link>
    </>
  );
}
