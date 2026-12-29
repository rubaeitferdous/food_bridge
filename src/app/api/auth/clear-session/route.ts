import { applySetCookies } from "better-auth/cookies";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";

function isLocalPath(value: string | null): value is string {
  return Boolean(value && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\"));
}

export async function GET(request: Request) {
  const signOutResponse = await auth.api.signOut({
    headers: request.headers,
    asResponse: true,
  });
  const requestedNext = new URL(request.url).searchParams.get("next");
  const loginUrl = new URL("/login", request.url);
  if (isLocalPath(requestedNext)) loginUrl.searchParams.set("next", requestedNext);
  const response = NextResponse.redirect(loginUrl);
  applySetCookies(response.headers, signOutResponse.headers.getSetCookie());
  return response;
}
