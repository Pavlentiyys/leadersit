import "dotenv/config";
import postgres from "postgres";

/**
 * Prepare e2e users in the dev DB:
 *  - student2/3 play module 1: their attempts reset, and they already own a cat;
 *  - student1 tests onboarding: their cat is removed.
 * (The XP/coin ledger is append-only by design and is left as is.)
 */
export default async function globalSetup() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const players = await sql`select id from "user" where email in ('student2@kotlid.local', 'student3@kotlid.local')`;
    for (const { id } of players) {
      await sql`delete from module_results where user_id = ${id}`;
      await sql`delete from module_attempts where user_id = ${id}`;
      await sql`insert into user_cats (user_id, spec) values (${id}, ${sql.json({ breed: "british" })}) on conflict (user_id) do nothing`;
    }
    await sql`delete from user_cats where user_id in (select id from "user" where email = 'student1@kotlid.local')`;
    // demo teams (tasks, events, chat cascade); the audit log is append-only and stays
    await sql`delete from teams where group_id in (select id from groups where name = 'Демо-группа')`;
    // admin e2e leftovers: teachers and groups it created; the demo threshold back to its default
    await sql`delete from verification where value in (select id from "user" where email like 'e2e-teacher-%@test.local')`;
    await sql`delete from "user" where email like 'e2e-teacher-%@test.local'`;
    await sql`delete from groups g where g.name like 'E2E %' and not exists (select 1 from enrollments e where e.group_id = g.id)`;
    await sql`insert into settings (key, value) values ('team_threshold', '50'::jsonb) on conflict (key) do update set value = excluded.value`;
  } finally {
    await sql.end();
  }
}
