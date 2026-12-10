import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Neon's connection strings carry `channel_binding`, which postgres.js would pass to the server as
// an unknown setting — and the connection would be refused.
const target = new URL(url);
target.searchParams.delete("channel_binding");
// On Vercel there are many small instances, each with its own pool: keep few connections, let idle
// ones go (so the database can sleep), and don't rely on prepared statements behind Neon's pooler.
const serverless = !!process.env.VERCEL;
const options = serverless ? { max: 5, idle_timeout: 20, prepare: !target.hostname.includes("-pooler.") } : { max: 10 };

// Reuse one pool across dev hot reloads.
const globalForDb = globalThis as unknown as { pgClient?: ReturnType<typeof postgres> };
const client = globalForDb.pgClient ?? postgres(target.href, options);
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
export { schema };
