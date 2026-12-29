import { AuthForm } from "@/components/auth-form";
import { getGoogleOAuthCredentials } from "@/lib/google-oauth";

export default function LoginPage() {
  return <AuthForm mode="login" googleSignInEnabled={Boolean(getGoogleOAuthCredentials())} />;
}
