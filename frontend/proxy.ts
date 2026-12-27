import { NextResponse, type NextRequest } from "next/server";
import {
  APP_ROUTES,
  AUTH_ROUTES,
  PUBLIC_PATHS,
  READY_REDIRECT_PATHS,
  UNVERIFIED_ALLOWED_PATHS,
} from "@/constants/routes";

interface ProxySessionUser {
  emailVerified?: boolean;
  onboarded?: boolean;
}

const API_INTERNAL_URL = (
  process.env.API_INTERNAL_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

function matchesPath(pathname: string, list: readonly string[]): boolean {
  return list.includes(pathname);
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const cookieHeader = request.headers.get("cookie") ?? "";
  const isPublic = matchesPath(pathname, PUBLIC_PATHS);

  const hasSessionCookie =
    cookieHeader.includes("better-auth.session_token=") ||
    cookieHeader.includes("__Secure-better-auth.session_token=");

  if (!hasSessionCookie) {
    if (isPublic) {
      return NextResponse.next();
    }
    const signInUrl = new URL(AUTH_ROUTES.SIGN_IN, request.url);
    signInUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(signInUrl);
  }

  let user: ProxySessionUser | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const response = await fetch(`${API_INTERNAL_URL}/api/auth/get-session`, {
      headers: { cookie: cookieHeader },
      cache: "no-store",
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.status >= 500) {
      // Fail open to client SessionGuard when the API is momentarily unreachable.
      return NextResponse.next();
    }

    if (response.ok) {
      const data = (await response.json()) as {
        user?: ProxySessionUser | null;
      } | null;
      user = data?.user ?? null;
    }
  } catch {
    // Timeout or network blip: fail open to client SessionGuard.
    return NextResponse.next();
  }

  if (!user) {
    if (isPublic) {
      return NextResponse.next();
    }
    const signInUrl = new URL(AUTH_ROUTES.SIGN_IN, request.url);
    signInUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(signInUrl);
  }

  if (!user.emailVerified) {
    if (matchesPath(pathname, UNVERIFIED_ALLOWED_PATHS)) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL(AUTH_ROUTES.VERIFY_EMAIL, request.url));
  }

  if (!user.onboarded) {
    if (pathname === AUTH_ROUTES.ONBOARDING) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL(AUTH_ROUTES.ONBOARDING, request.url));
  }

  if (matchesPath(pathname, READY_REDIRECT_PATHS)) {
    return NextResponse.redirect(new URL(APP_ROUTES.QUESTS, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)",
  ],
};
