import { createHmac } from "node:crypto";

/** Deployment switches read from the environment in one place. */

/**
 * Can we send email? Locally yes (Mailpit); in production only with SMTP configured. Without it
 * nobody could confirm an address, so registration and password reset are switched off.
 */
export const mailEnabled = !!process.env.SMTP_HOST || (process.env.NODE_ENV !== "production" && !process.env.VERCEL);

/**
 * A public demo stand: the login page offers ready accounts, whose password everyone knows — so
 * nobody may change those accounts (see the hook in auth.ts).
 */
export const demoMode = process.env.DEMO_MODE === "1";

/**
 * What signs the sessions. A demo stand may do without its own: it is then derived from the database
 * password — just as secret, and stable for as long as the database is the same.
 */
export const authSecret = process.env.BETTER_AUTH_SECRET ?? (demoMode && process.env.DATABASE_URL ? createHmac("sha256", process.env.DATABASE_URL).update("kotlid session signing").digest("base64") : undefined);

/** Our own address. On Vercel it is known without configuration. */
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const baseUrl = process.env.BETTER_AUTH_URL ?? (host ? `https://${host}` : undefined);
