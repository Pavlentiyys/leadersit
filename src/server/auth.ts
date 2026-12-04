import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import * as schema from "./db/schema";
import { actionEmail, sendMail } from "./mail";
import { PASSWORD_MIN } from "@/lib/password";

export const auth = betterAuth({
  appName: "Котлид",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendMail(
        actionEmail({
          to: user.email,
          subject: "Котлид: сброс пароля",
          greeting: `Привет, ${user.name}!`,
          body: "Кто-то (надеемся, ты) попросил сбросить пароль. Ссылка действует 1 час.",
          cta: "Задать новый пароль",
          url,
        }),
      );
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendMail(
        actionEmail({
          to: user.email,
          subject: "Котлид: подтверди почту",
          greeting: `Привет, ${user.name}!`,
          body: "Подтверди почту, чтобы начать курс «Лидерство в IT».",
          cta: "Подтвердить почту",
          url,
        }),
      );
    },
  },
  user: {
    additionalFields: {
      role: { type: ["student", "teacher", "admin"], required: false, defaultValue: "student", input: false },
      nickname: { type: "string", required: false, input: false },
      firstName: { type: "string", required: false, input: false },
      lastName: { type: "string", required: false, input: false },
    },
  },
  hooks: {
    // Registration requires an invite code + PD consent, which only our server action
    // (src/actions/register.ts) validates. Block the public HTTP sign-up endpoint; the
    // server action calls auth.api.signUpEmail directly (no incoming request).
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email" && ctx.request) {
        throw new APIError("FORBIDDEN", { message: "Регистрация доступна только по коду группы" });
      }
    }),
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    // Limits are per IP. A university classroom shares one NAT address and everyone signs in at
    // the start of a class, so the default (3 per 10 s) would lock students out.
    customRules: {
      "/sign-in/email": { window: 60, max: 60 },
      "/request-password-reset": { window: 60, max: 10 },
      "/send-verification-email": { window: 60, max: 10 },
    },
  },
  telemetry: { enabled: false },
  plugins: [nextCookies()], // must stay last
});

export type Session = typeof auth.$Infer.Session;
export type Role = "student" | "teacher" | "admin";
