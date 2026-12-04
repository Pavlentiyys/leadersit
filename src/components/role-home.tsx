import type { Role } from "@/server/auth";
import { requireUser } from "@/server/dal/session";
import { SignOutButton } from "./sign-out-button";

/** Temporary role landing used until each area is built; enforces the role in the DAL. */
export async function RoleHome({ roles, title }: { roles: readonly Role[]; title: string }) {
  const user = await requireUser(roles);
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-bold">{title}</h1>
      <p className="text-ink-soft">
        {user.name} · {user.nickname ?? user.email} · роль: {user.role}
      </p>
      <SignOutButton />
    </main>
  );
}
