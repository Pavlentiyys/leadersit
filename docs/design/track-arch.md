## 1. Next.js 16.5 details that affect this design

Docs read: `messages/middleware-to-proxy.md`, `messages/proxy-new-signature.md`, `messages/revalidate-tag-single-arg.md`, `app/guides/upgrading/version-16.md`, `app/api-reference/file-conventions/proxy.md`, `app/getting-started/proxy.md`, `app/api-reference/config/next-config-js/cacheComponents.md`, `app/guides/authentication-with-cache-components.md`, `app/guides/data-security.md`, `app/guides/server-actions.md`, `app/guides/self-hosting.md`, `app/getting-started/route-handlers.md`, `app/api-reference/functions/updateTag.md`, `app/api-reference/functions/forbidden.md`, `app/api-reference/config/next-config-js/output.md`.

- **`middleware.ts` is deprecated; the file is now `proxy.ts`** and exports `proxy(request)`. It always runs on Node, and any `runtime` export makes the build fail. Use it only for a quick cookie-presence redirect. The docs say it is not for session management or authorization. Exclude `_next/static`, `_next/image` and `public` from the matcher.
- **`cacheComponents: true` + `partialPrefetching: true` are already on in `next.config.ts`.** Consequences:
  - Reading `cookies()`/`headers()` (which includes `auth.api.getSession`) outside `<Suspense>` is a build error.
  - A plain `'use cache'` cannot read cookies. Resolve the user outside and pass the id in, or use `'use cache: private'`.
  - Route segment `dynamic`/`runtime` exports are not supported.
  - Routes are kept hidden through React `<Activity>` instead of being unmounted. The Three.js canvas must free the renderer and GPU resources in effect cleanup and rebuild them when the effect runs again.
- **Caching:**
  - Published module content uses `'use cache'` + `cacheTag('mv:'+id)`.
  - The leaderboard uses `cacheLife` with a short lifetime.
  - Per-user progress is never stored in a shared cache.
  - `updateTag` works only inside server actions and gives read-your-own-writes.
  - `revalidateTag(tag, 'max')` needs two arguments; the one-argument form is deprecated.
- **Async request APIs only:** `await params`, `await searchParams`, `await cookies()`, `await headers()`. Use the generated `PageProps<'/m/[slug]'>` types (`next typegen`).
- **Server actions:**
  - Treat each action as a public POST endpoint. Check authentication and role inside every action, through a `server-only` data access layer (DAL); a page-level check does not cover them.
  - Next checks `Origin` against `Host`/`X-Forwarded-Host` for CSRF, so nginx must forward `X-Forwarded-Host`.
  - Body limit is 1 MB, so image uploads go through a route handler.
  - Set `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` and `deploymentId` to handle version skew across deploys.
- **Route handlers:** not cached by default. Under Cache Components, a GET handler follows the page model.
- **Other:** Node ≥20.9 is required, so use the `node:22` image. Turbopack is the default, and `next lint` is gone (use the ESLint CLI). `output: 'standalone'` for Docker. nginx needs `proxy_buffering off` for streaming. `forbidden()`/`unauthorized()` need the experimental `authInterrupts` flag; optional, otherwise use `redirect`/`notFound`.

## 2. Folder and route map

```
proxy.ts                         # optimistic: getSessionCookie → /login
app/
 (marketing)/page.tsx, privacy/  # landing, политика ПД
 (auth)/register?code=  login  verify-email(/sent,/done)  forgot-password  reset-password?token=
 (student)/layout.tsx            # DAL requireRole('student') in Suspense
   map/                          # 3D world, islands
   m/[slug]/  theory/  scenario/  quiz/  result/[attemptId]/
   profile/  profile/wardrobe/  shop/  achievements/  leaderboard/  settings/
 teacher/  groups/[gid]/ {invites, schedule, students/[uid], gradebook, help}
   groups/[gid]/gradebook.csv/route.ts
 admin/  modules/[id]/ {theory, scenario, quiz, settings(weights,island), versions, preview}
   teachers/  groups/  skins/  achievements/  audit/
 api/auth/[...all]/route.ts      # toNextJsHandler(auth)
 api/uploads/route.ts  api/health/route.ts
src/server/ db/schema/*.ts  db/index.ts  auth.ts  mail.ts  dal/*  (all 'server-only')
  services/ scoring, scenario-engine, quiz, economy, achievements, unlock, leaderboard, gradebook
src/content/ zod schemas (theory/scenario/quiz), graph-validate.ts (shared by editor and publish)
src/actions/ *.ts ('use server', thin → DAL/services)
```

On the teacher `help` page the teacher can **resend** a verification or reset email for their own student. Teachers never see or set passwords.

## 3. Drizzle schema (Postgres)

**Auth (Better Auth CLI generates these):** `user`, `session`, `account`, `verification`. Extra fields on `user`: `role` enum `student|teacher|admin` (`input:false`), `nickname` unique, `firstName`, `lastName`.

**People and groups**
- `groups(id, name, course_year, created_by)`
- `group_teachers(group_id, teacher_id)` PK
- `enrollments(user_id PK, group_id)`
- `invite_codes(id, code unique, group_id, created_by, max_uses, uses, expires_at, revoked_at)`
- `pd_consents(id, user_id, policy_version, text_sha256, granted_at, ip, user_agent, withdrawn_at)`

**Content**
- `modules(id, slug, order_idx, title, island_config jsonb, current_version_id)`
- `module_drafts(module_id PK, theory_doc jsonb (TipTap), scenario_graph jsonb, quiz jsonb, weights jsonb {q:40,s:40,t:20}, rev int, updated_by, updated_at)`. `rev` is for optimistic concurrency.
- `module_versions(id, module_id, version_no, theory_doc, scenario_graph, quiz, weights, content_sha256, published_by, published_at)`. Unique on `(module_id, version_no)`. A trigger rejects UPDATE and DELETE, so published versions are immutable.
- `group_module_schedule(group_id, module_id, opens_at, deadline_at null)` PK. Times are stored in UTC and shown in Europe/Moscow.
- `settings(key, value jsonb)`: default weights, max attempts.

**Attempts**
- `module_attempts(id, user_id, module_id, module_version_id, kind graded|practice, attempt_no smallint null CHECK 1..3, status in_progress|submitted|abandoned, theory_score, scenario_score, quiz_score, total_score, idempotency_key unique, started_at, submitted_at)`
  - Unique `(user_id, module_id, attempt_no)` where `kind = 'graded'`.
  - A partial unique index allows one `in_progress` attempt per user per module.
- `theory_progress(user_id, module_version_id, blocks_seen jsonb, mini_answers jsonb, score)`
- `scenario_runs(attempt_id PK, current_node_id, meters jsonb {morale, trust, deadline}, path jsonb[], step int, finished_at)`
- `quiz_responses(attempt_id, question_id, answer jsonb, correct bool, points)`
- `module_results(user_id, module_id, best_attempt_id, best_score)`. This is a materialized "best" row, updated in the same transaction as the attempt.

**Economy**
- `ledger(id bigserial, user_id, currency xp|coin, amount int, reason, source_type, source_id, dedupe_key unique, created_at)`. Append-only: REVOKE UPDATE/DELETE from the app role.
- `profiles_stats(user_id PK, xp_total, coins, level, xp_reached_at) CHECK coins >= 0`. Updated in the same transaction as the ledger insert.
- `achievements(id, code, title, rarity, criteria jsonb, reward_skin_id)`, `user_achievements(user_id, achievement_id, awarded_at)` PK.
- `skins(id, code, slot fur|hat|glasses|scarf|accessory, rarity, source default|shop|achievement, price_coins null, voxel_spec jsonb)`, with `CHECK (source <> 'achievement' OR price_coins IS NULL)`.
- `user_skins(user_id, skin_id, acquired_via, at)` PK, `user_equipped(user_id, slot, skin_id)` PK.

**Audit:** `audit_log(actor_id, action, entity, entity_id, meta jsonb, at)`. Covers publish, role changes, CSV exports and invite actions.

## 4. Anti-cheat

- **Data sent to the client:** DTO projections only. Scenario nodes carry text, speaker cat and choice `{id, label}`; effects and targets are left out. Quizzes send stems and shuffled options, with no `correct` field. Mini-questions are checked through an action.
- **Scenario:** the client sends `chooseAction(attemptId, choiceId)`. The server locks the `scenario_runs` row (`FOR UPDATE`) and checks that the choice belongs to `current_node_id` of the pinned version. It then applies effects, clamps meters to 0..100, appends to the path and returns the next node DTO plus the new meters.
- **Answer reveal:** the quiz result shows right/wrong per question. The correct option is revealed only after all graded attempts are used or the deadline has passed.
- **Attempt start:** done in one transaction. Check unlock (previous module passed, `now ≥ opens_at`), then the deadline. The attempt number is the count of existing graded attempts + 1. Beyond 3, or after the deadline, the attempt is `practice` and earns no points. The unique index blocks races.
- **Idempotency:** a client UUID goes into `idempotency_key`. Ledger `dedupe_key` is `attempt:{id}:xp`, `ach:{code}`, `buy:{skin}`, so a second submit returns the stored result. Awards are computed only from server state.
- **Rate limits:**
  - nginx `limit_req` on `/api/auth` and on action POSTs.
  - Better Auth's built-in limiter (`storage:'database'`).
  - Per-user in-process limits on choose/submit. This is enough for a single instance.
- **Hardening:**
  - Every teacher query joins `group_teachers`.
  - CSV cells starting with `= + - @` get a `'` prefix.
  - TipTap content is rendered by our own renderer with no raw HTML; links are limited to http/https.
  - Uploads are MIME-checked and re-encoded with sharp.

## 5. Auth (Better Auth)

```ts
betterAuth({ database: drizzleAdapter(db,{provider:'pg'}),
  emailAndPassword:{ enabled:true, requireEmailVerification:true, minPasswordLength:10,
    sendResetPassword: ({user,url}) => mail(...), revokeSessionsOnPasswordReset:true },
  emailVerification:{ sendOnSignUp:true, autoSignInAfterVerification:true, sendVerificationEmail },
  user:{ additionalFields:{ role:{type:'string',input:false,defaultValue:'student'}, nickname:{...} } },
  hooks:{ before: createAuthMiddleware(validate inviteCode + consent on '/sign-up/email') },
  databaseHooks:{ user:{ create:{ after: consume code (UPDATE … WHERE uses<max_uses AND not expired RETURNING), insert enrollment + pd_consent } } },
  rateLimit:{ enabled:true, storage:'database' }, plugins:[nextCookies()] /* last */ })
```

- **Roles:** use the `role` field directly, not the `admin` plugin, to avoid its impersonation endpoints. Admins create teacher accounts from the admin UI.
- **Login:** an unverified login returns 403. The UI then offers to resend the verification email.
- **Session reads:** `auth.api.getSession({headers: await headers()})` inside the DAL, always behind `<Suspense>`.
- **Proxy:** `getSessionCookie()` from `better-auth/cookies`.
- **Mail:** nodemailer over SMTP; Mailpit `:1025` in dev.
- **Uncertain: Next 16 compatibility.** Better Auth is not installed, so I could not check it in `node_modules`. From general knowledge, 1.3+/1.4 supports Next 15/16 (`toNextJsHandler`, `nextCookies`). Pin the version and spend day 1 on a spike: sign-up → verify → reset under `cacheComponents`. Also check that the `hooks.before` body access and the `databaseHooks` signatures match the pinned version.

## 6. Leaderboard

- `xp_total` lives in `profiles_stats`. Ties break on `xp_reached_at` ascending.
- **In-group:** `rank() OVER (PARTITION BY e.group_id ORDER BY xp_total DESC, xp_reached_at)`. Select `LIMIT 10` + the row where `user_id = $me`, in one CTE.
- **Group vs group:** `avg(xp_total)` over students with at least one attempt, ranked. Average keeps groups of different sizes comparable. Show top 10 + own group.
- **Output fields:** `nickname`, `avatar` (equipped skins), `xp`, `level`, `rank`. Never names or grades.
- **Caching:** `'use cache'` keyed by group id, `cacheTag('lb:'+gid)`, `cacheLife` around 60 s. After an XP award, call `revalidateTag('lb:'+gid,'max')`.
- **Index:** `(group_id)` on enrollments, `(xp_total DESC)` on stats.

## 7. 152-FZ

- **Hosting:** database, backups and the app on a VPS inside Russia (Selectel/Timeweb/Yandex Cloud), per the data-localisation rule (Art. 18 p.5).
- **SMTP:** the university's own server or a Russian provider. Email addresses count as personal data.
- **No foreign third parties:** no analytics, Sentry or CDN fonts. `next/font` self-hosts fonts.
- **Consent:**
  - A separate, unticked checkbox linking to a separate consent document. Since 01.09.2025 consent must be separate from other documents — have university legal confirm this.
  - Store `policy_version`, text hash, time, IP and user agent.
  - Withdrawal from settings anonymises the account. Ledger and grade rows stay under a pseudonymous id; the policy text must allow this.
- **Data minimisation:** collect only email, first/last name (gradebook), nickname and password hash. No phone or birthdate.
  - IP is kept in the consent record and in sessions only, with sessions purged after 30 days.
  - Logs keep no request bodies.
- **Operator:** the university is the data operator and handles any notification to Roskomnadzor. Add the policy page to `privacy/`.

## 8. Deployment

`docker-compose.yml`:
- `postgres:17-alpine` with a volume and a `pg_isready` healthcheck.
- `migrate`: a one-shot service running the drizzle-orm `migrate()` script against committed `drizzle/*.sql`, which `drizzle-kit generate` creates in dev. Never `push` in prod.
- `app`: standalone build on `node:22-alpine` as a non-root user, `depends_on` migrate completed.
- `mailpit` (`axllent/mailpit`, ports 8025/1025), in the `dev` profile.
- `caddy` or nginx for TLS, rate limits and no buffering, in the `prod` profile.
- Nightly `pg_dump` to encrypted storage in Russia.

Environment variables: `DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, SMTP_HOST/PORT/USER/PASS/FROM, NEXT_SERVER_ACTIONS_ENCRYPTION_KEY, DEPLOYMENT_VERSION, UPLOAD_DIR, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, APP_TZ=Europe/Moscow`.

`scripts/seed.ts` is idempotent:
- Creates the admin through `auth.api.signUpEmail`, then sets `role=admin` and `emailVerified=true`.
- Loads M1 and M2 from `content/seed/m1.json` and `m2.json`, validates them with Zod and the graph validator, and publishes them as v1.
- Adds default skins and achievements.
- Dev only: a demo group, a teacher and an invite code.

## 9. Testing

**Vitest (pure functions):**
- scoring: weights, rounding, best-of-3, practice runs give 0 points, deadline cutoff
- `graph-validate`: dead ends, unreachable nodes, cycles, dangling targets, an ending without an outcome
- scenario engine: meter clamping, deterministic replay
- economy: dedupe, coins never below 0, achievement-only skins cannot be bought, level curve
- unlock: sequential order + open date, including the Moscow timezone boundary
- **leak test:** deep-walk every serialized DTO for `correct`, `effects`, `target`

**Integration (real Postgres from compose):**
- 5 parallel graded submissions → only 3 accepted
- a double submit returns the same result
- a publish during an attempt → the attempt stays on the old version
- a teacher cannot read another teacher's group

**Playwright** (desktop and mobile projects, reduced motion, WebGL disabled → 2D fallback):
- register with invite code → read the verification link via the Mailpit API → login → M1 theory → scenario → quiz → XP and leaderboard
- password reset via Mailpit
- teacher: invite code, schedule, CSV export
- admin: edit draft → validation errors → preview → publish
