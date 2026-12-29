import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import type { UserRole } from "@/models/user";

export async function getCurrentUser() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

export async function requireRole(roles: readonly UserRole[]) {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/clear-session?next=%2Flogin");
  if (!user.role) redirect("/onboarding");
  if (!roles.includes(user.role as UserRole)) redirect("/dashboard");
  return user;
}
