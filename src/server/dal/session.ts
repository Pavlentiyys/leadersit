import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth, type Role } from "@/server/auth";

/**
 * Data-access-layer session helpers. Every page AND every server action must authorize
 * through these — proxy.ts only does an optimistic cookie-presence redirect.
 * Callers must render under <Suspense> (cacheComponents: reading headers is dynamic).
 */
export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getSession>>>["user"];

export async function requireUser(roles?: readonly Role[]): Promise<CurrentUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  const role = session.user.role as Role;
  if (roles && !roles.includes(role)) redirect(homeFor(role));
  return session.user;
}

/** For server actions: throws instead of redirecting. */
export async function assertUser(roles?: readonly Role[]): Promise<CurrentUser> {
  const session = await getSession();
  if (!session) throw new AuthError("UNAUTHENTICATED");
  if (roles && !roles.includes(session.user.role as Role)) throw new AuthError("FORBIDDEN");
  return session.user;
}

export class AuthError extends Error {
  constructor(public code: "UNAUTHENTICATED" | "FORBIDDEN") {
    super(code);
  }
}

export function homeFor(role: Role): string {
  if (role === "admin") return "/admin";
  if (role === "teacher") return "/teacher";
  return "/map";
}
