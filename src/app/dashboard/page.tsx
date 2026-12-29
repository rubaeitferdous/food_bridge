import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/require-user";

export const instant = false;

export default async function DashboardIndex() {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/clear-session?next=%2Flogin");
  if (!user.role) redirect("/onboarding");
  redirect(`/dashboard/${user.role}`);
}
