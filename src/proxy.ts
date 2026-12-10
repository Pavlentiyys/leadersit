import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only (cookie presence). Real authorization happens in the DAL.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/login", request.url);
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/map/:path*",
    "/m/:path*",
    "/profile/:path*",
    "/u/:path*",
    "/wardrobe/:path*",
    "/shop/:path*",
    "/achievements/:path*",
    "/leaderboard/:path*",
    "/team/:path*",
    "/reviews/:path*",
    "/onboarding/:path*",
    "/teacher/:path*",
    "/admin/:path*",
  ],
};
