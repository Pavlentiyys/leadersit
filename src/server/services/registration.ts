import "server-only";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { PASSWORD_HINT, PASSWORD_MIN } from "@/lib/password";
import { PD_CONSENT_SHA256, PD_POLICY_VERSION } from "@/content/legal";
import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { enrollments, inviteCodes, pdConsents, user } from "@/server/db/schema";

import { NICKNAME_RE } from "@/lib/nickname-param";
export { NICKNAME_RE };

export const registerInput = z.object({
  email: z
    .string()
    .trim()
    .min(1, { error: "Нужна почта" })
    .pipe(z.email({ error: "Похоже, в почте опечатка" }))
    .transform((s) => s.toLowerCase()),
  password: z.string().min(PASSWORD_MIN, { error: PASSWORD_HINT }).max(128),
  firstName: z.string().trim().min(1, { error: "Нужно имя" }).max(60),
  lastName: z.string().trim().min(1, { error: "Нужна фамилия" }).max(60),
  nickname: z.string().trim().regex(NICKNAME_RE, { error: "Ник: 3–24 символа, буквы, цифры, _ или -" }),
  inviteCode: z.string().trim().toUpperCase().min(4, { error: "Нужен код группы" }).max(32),
  consent: z.literal(true, { error: "Нужно согласие на обработку персональных данных" }),
});
export type RegisterInput = z.infer<typeof registerInput>;

export type RegisterResult =
  | { ok: true }
  | { ok: false; field?: keyof RegisterInput; message: string };

/** Dashes are decoration: «NZM98N7R» finds NZM9-8N7R, the way people retype a code. */
function activeCodeWhere(code: string) {
  return and(
    sql`replace(${inviteCodes.code}, '-', '') = ${code.replace(/[\s-]/g, "")}`,
    isNull(inviteCodes.revokedAt),
    lt(inviteCodes.uses, inviteCodes.maxUses),
    or(isNull(inviteCodes.expiresAt), gt(inviteCodes.expiresAt, sql`now()`)),
  );
}

export async function registerStudent(input: RegisterInput, meta: { ip?: string; userAgent?: string }): Promise<RegisterResult> {
  // Cheap pre-checks for friendly errors (authoritative checks happen in the transaction).
  const [code] = await db.select({ id: inviteCodes.id }).from(inviteCodes).where(activeCodeWhere(input.inviteCode)).limit(1);
  if (!code) return { ok: false, field: "inviteCode", message: "Код группы не найден или больше не действует" };

  const [taken] = await db.select({ id: user.id }).from(user).where(eq(user.nickname, input.nickname)).limit(1);
  if (taken) return { ok: false, field: "nickname", message: "Этот ник уже занят" };

  let userId: string;
  try {
    // Called server-side without a request → passes the sign-up guard hook in auth.ts. No email
    // confirmation: this also opens the session (nextCookies sets the cookie on the server action's
    // response). If the enrollment below fails, deleting the user cascades to that session.
    const res = await auth.api.signUpEmail({
      body: { email: input.email, password: input.password, name: `${input.firstName} ${input.lastName}` },
    });
    userId = res.user.id;
  } catch (err) {
    if (err instanceof APIError) {
      const msg = String(err.body?.code ?? err.message);
      if (/EXIST/i.test(msg)) return { ok: false, field: "email", message: "Аккаунт с этой почтой уже есть — войди или восстанови пароль" };
      if (/PASSWORD/i.test(msg)) return { ok: false, field: "password", message: `Пароль не подходит: ${PASSWORD_HINT.toLowerCase()}` };
    }
    throw err;
  }

  try {
    await db.transaction(async (tx) => {
      const [consumed] = await tx
        .update(inviteCodes)
        .set({ uses: sql`${inviteCodes.uses} + 1` })
        .where(activeCodeWhere(input.inviteCode))
        .returning({ groupId: inviteCodes.groupId });
      if (!consumed) throw new InviteGoneError();

      await tx
        .update(user)
        .set({ nickname: input.nickname, firstName: input.firstName, lastName: input.lastName, role: "student" })
        .where(eq(user.id, userId));
      await tx.insert(enrollments).values({ userId, groupId: consumed.groupId });
      await tx.insert(pdConsents).values({
        userId,
        policyVersion: PD_POLICY_VERSION,
        textSha256: PD_CONSENT_SHA256,
        ip: meta.ip,
        userAgent: meta.userAgent,
      });
    });
  } catch (err) {
    // Roll back the auth user so the student can retry with the same email.
    await db.delete(user).where(eq(user.id, userId));
    if (err instanceof InviteGoneError) return { ok: false, field: "inviteCode", message: "Код группы только что закончился — попроси новый у преподавателя" };
    if (isUniqueViolation(err)) return { ok: false, field: "nickname", message: "Этот ник уже занят" };
    throw err;
  }
  return { ok: true };
}

class InviteGoneError extends Error {}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}
