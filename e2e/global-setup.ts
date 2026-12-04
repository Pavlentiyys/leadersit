import "dotenv/config";
import postgres from "postgres";

/**
 * Reset the module attempts of the e2e students so every run starts from attempt 1.
 * (The XP/coin ledger is append-only by design and is left as is.)
 */
export default async function globalSetup() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const users = await sql`select id from "user" where email in ('student2@kotlid.local', 'student3@kotlid.local')`;
    const ids = users.map((u) => u.id as string);
    if (ids.length) {
      await sql`delete from module_results where user_id in ${sql(ids)}`;
      await sql`delete from module_attempts where user_id in ${sql(ids)}`;
    }
  } finally {
    await sql.end();
  }
}
