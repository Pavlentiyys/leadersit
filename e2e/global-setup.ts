import "dotenv/config";
import postgres from "postgres";

/**
 * Prepare e2e users in the dev DB:
 *  - student2/3 play module 1: their attempts reset, and they already own a cat;
 *  - student1 tests onboarding: their cat is removed;
 *  - student2/3 also shop: their skins, outfit and achievements are cleared, earlier e2e
 *    purchases are removed from the ledger (the one test-only bypass of its append-only trigger,
 *    as the integration tests do on cleanup) and the balance is topped up to 100 coins with an
 *    ordinary ledger entry.
 */
export default async function globalSetup() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const players = await sql`select id from "user" where email in ('student2@kotlid.local', 'student3@kotlid.local')`;
    for (const { id } of players) {
      await sql`delete from module_results where user_id = ${id}`;
      await sql`delete from module_attempts where user_id = ${id}`;
      await sql`insert into user_cats (user_id, spec) values (${id}, ${sql.json({ breed: "british" })}) on conflict (user_id) do nothing`;
      await sql`delete from user_equipped where user_id = ${id}`;
      await sql`delete from user_skins where user_id = ${id}`;
      await sql`delete from user_achievements where user_id = ${id}`;
      await sql.begin(async (tx) => {
        await tx`alter table ledger disable trigger ledger_append_only`;
        await tx`delete from ledger where dedupe_key like ${`purchase:${id}:%`}`;
        await tx`alter table ledger enable trigger ledger_append_only`;
      });
      const [stats] = await sql`select coins from profile_stats where user_id = ${id}`;
      const topUp = 100 - Number(stats?.coins ?? 0);
      if (topUp !== 0) {
        await sql`insert into ledger (user_id, currency, amount, reason, dedupe_key) values (${id}, 'coin', ${topUp}, 'e2e: баланс 100', ${`e2e-topup:${id}:${Date.now()}`})`;
        await sql`insert into profile_stats (user_id, coins) values (${id}, 100) on conflict (user_id) do update set coins = 100`;
      }
    }
    await sql`delete from user_cats where user_id in (select id from "user" where email = 'student1@kotlid.local')`;
    // profile e2e (TC-01/TC-10): demo students start with an empty profile and their seed names
    await sql`delete from student_profiles where user_id in (select id from "user" where email in ('student1@kotlid.local', 'student2@kotlid.local', 'student3@kotlid.local'))`;
    for (const [email, first, last] of [
      ["student1@kotlid.local", "Анна", "Иванова"],
      ["student2@kotlid.local", "Борис", "Петров"],
      ["student3@kotlid.local", "Вера", "Сидорова"],
    ])
      await sql`update "user" set first_name = ${first}, last_name = ${last}, name = ${`${first} ${last}`} where email = ${email}`;
    // demo teams (tasks, events, chat cascade); the audit log is append-only and stays
    await sql`delete from teams where group_id in (select id from groups where name = 'Демо-группа')`;
    await sql`delete from peer_rounds where group_id in (select id from groups where name = 'Демо-группа')`;
    // admin e2e leftovers: teachers and groups it created; the demo threshold back to its default
    await sql`delete from verification where value in (select id from "user" where email like 'e2e-teacher-%@test.local')`;
    await sql`delete from "user" where email like 'e2e-teacher-%@test.local'`;
    // auth e2e: students it registered with DEMO-2027 go, and the code's counter gives their uses back
    const signups = await sql`delete from "user" where email like 'e2e-student-%@test.local' returning id`;
    if (signups.length) await sql`update invite_codes set uses = greatest(uses - ${signups.length}, 0) where code = 'DEMO-2027'`;
    await sql`delete from groups g where g.name like 'E2E %' and not exists (select 1 from enrollments e where e.group_id = g.id)`;
    await sql`insert into settings (key, value) values ('team_threshold', '50'::jsonb) on conflict (key) do update set value = excluded.value`;
    // Better Auth's sign-in limit (60 per IP) only resets after 60 s with no sign-in at all; a run signs
    // in ~40 times from one IP, so a second run started right after the first got 429 midway
    await sql`delete from rate_limit`;
  } finally {
    await sql.end();
  }
}
