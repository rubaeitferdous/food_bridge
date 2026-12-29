import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";
import { getGoogleOAuthCredentials } from "@/lib/google-oauth";

type RegisterSearchParams = Promise<{ role?: string | string[] | undefined }>;

async function RegisterForm({ searchParams }: { searchParams: RegisterSearchParams }) {
  const params = await searchParams;
  const role = Array.isArray(params.role) ? params.role[0] : params.role;
  return (
    <AuthForm
      mode="register"
      initialRole={role}
      googleSignInEnabled={Boolean(getGoogleOAuthCredentials())}
    />
  );
}

export default function RegisterPage({ searchParams }: { searchParams: RegisterSearchParams }) {
  return (
    <Suspense
      fallback={
        <AuthForm mode="register" googleSignInEnabled={Boolean(getGoogleOAuthCredentials())} />
      }
    >
      <RegisterForm searchParams={searchParams} />
    </Suspense>
  );
}
