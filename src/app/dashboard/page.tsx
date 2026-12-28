import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/require-user";

export const instant = false;

export default async function DashboardIndex() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  redirect(`/dashboard/${user.role}`);
}
