import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth/onboarding-form";
import { getUserOrganization } from "@/lib/services/claims";
import { getCurrentUser } from "@/lib/require-user";
import type { UserRole } from "@/models/user";

export const instant = false;

const roles = ["admin", "donor", "charity", "volunteer"] as const;

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/api/auth/clear-session?next=%2Flogin");
  const role = roles.includes(user.role as (typeof roles)[number]) ? user.role as UserRole : null;
  if (role === "admin") redirect("/dashboard/admin");

  const organization = role === "charity" ? await getUserOrganization(user.id) : null;
  if (role && user.phone && user.area && (role !== "charity" || organization)) {
    redirect(`/dashboard/${role}`);
  }

  return (
    <OnboardingForm
      currentRole={role}
      name={user.name ?? ""}
      phone={user.phone ?? ""}
      area={user.area ?? ""}
      hasOrganization={Boolean(organization)}
    />
  );
}
