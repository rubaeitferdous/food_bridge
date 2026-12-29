import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { getGoogleOAuthCredentials } from "@/lib/google-oauth";
import { getCurrentUser } from "@/lib/require-user";

type LoginSearchParams = Promise<{ next?: string | string[] | undefined }>;

export const instant = false;

function isLocalPath(value: string | undefined): value is string {
  return Boolean(value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\"));
}

export default async function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  return (
    <AuthForm
      mode="login"
      nextPath={isLocalPath(next) ? next : undefined}
      googleSignInEnabled={Boolean(getGoogleOAuthCredentials())}
    />
  );
}
