import "server-only";

import { getCurrentUser } from "@/lib/require-user";
import type { UserRole } from "@/models/user";

export async function requireApiUser() {
  const user = await getCurrentUser();
  if (!user) {
    return {
      response: Response.json({ error: "Authentication required." }, { status: 401 }),
    } as const;
  }
  return { user } as const;
}

export async function requireApiRole(roles: readonly UserRole[]) {
  const result = await requireApiUser();
  if ("response" in result) return result;
  if (!result.user.role || !roles.includes(result.user.role as UserRole)) {
    return {
      response: Response.json({ error: "You do not have permission for this action." }, { status: 403 }),
    } as const;
  }
  return result;
}
