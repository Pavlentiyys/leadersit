import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import { baseUrl, demoMode } from "./env";
import * as schema from "./db/schema";
import { actionEmail, sendMail } from "./mail";
import { PASSWORD_MIN } from "@/lib/password";

/** All that visitors of the demo stand may do with the shared accounts over HTTP. */
const DEMO_ALLOWED = new Set(["/sign-in/email", "/sign-out", "/get-session"]);

export const auth = betterAuth({
  appName: "Котлид",
  baseURL: baseUrl,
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
    sendResetPassword: async ({ user, url }, request) => {
      // No incoming request = called from our own server code, which only happens when an admin
      // creates a teacher account (src/server/services/admin.ts) → invitation wording, «вы».
      if (!request) {
        await sendMail(
          actionEmail({
            to: user.email,
            subject: "Котлид: вас пригласили преподавателем",
            greeting: `Здравствуйте, ${user.name}!`,
            body: "Администратор создал для вас кабинет преподавателя курса «Лидерство в IT». Задайте пароль, чтобы войти. Ссылка действует 1 час; если она истекла, воспользуйтесь «Забыли пароль?» на странице входа.",
            cta: "Задать пароль",
            url,
            footer: "Если вы не ждали этого письма — просто проигнорируйте его.",
          }),
        );
        return;
      }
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
      if (demoMode && ctx.request && !DEMO_ALLOWED.has(ctx.path)) {
        throw new APIError("FORBIDDEN", { message: "На демо-стенде это отключено" });
      }
      if (ctx.path === "/sign-up/email" && ctx.request) {
        throw new APIError("FORBIDDEN", { message: "Регистрация доступна только по коду группы" });
      }
    }),
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    // Limits are per IP. A university classroom shares one NAT address and everyone signs in at
    // the start of a class, so the default (3 per 10 s) would lock students out. Note: Better Auth's
    // window is not fixed — the count only resets after `window` seconds with no request at all, so
    // `max` is the number of sign-ins one IP gets while they keep coming at least once a minute.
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
