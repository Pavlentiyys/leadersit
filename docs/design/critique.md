## (a) Decision coverage gaps and contradictions

- **D21, curriculum.** The M1 title is changed to «Из разработчика в лидеры: стили…». Restore «Стили лидерства и ситуационное лидерство».
- **D8, 3d vs curriculum: the cast conflicts.**
  - 3d has Луна/сфинкс QA, Пиксель/рыжий junior, Граф/британец client, Сая/сиамская PM and Ночь/чёрный DevOps.
  - Curriculum has Сима/сиамская, Тим/британец junior, Рыжик/бенгал, Ося/сфинкс DevOps, Фрося/вислоухая and Аркадий Палыч/перс.
  - Curriculum should win, since it is the content. 3d needs bengal (rosettes pattern), scottish-fold and persian presets.
- **D8/D10, 3d vs design: Котлид's colour conflicts.** 3d makes him a grey-blue tabby, while design says "`--ginger` = the Котлид cat". Pick one before tuning the palette.
- **D11: economy numbers are undefined in every track.** Missing: XP and coins per module, score, achievement and streak; the level curve; skin prices; the achievement catalogue and its criteria DSL. Also undecided: whether students pick a breed or are always a Котлид-base cat. Arch has no `user_cat_spec` column.
- **D14: no track designs the editors.** Missing:
  - React Flow node types (start, dialogue, choice, narration/continue, router, ending).
  - TipTap custom-node schemas, widget config UI and the quiz editor. Decision 14 omits the quiz editor, but it is required.
  - Preview isolation: no attempts or ledger writes.
  - A note that the editors are desktop-only.
- **D16 vs design track: answers leak.** Design shows "Проверить → verdict with explanation" per question. Curriculum's "Why" texts reveal the answer, and arch reveals answers only after attempts are exhausted. Decide whether explanations come after submit or after attempts end.
  - Separately, 9–10 fixed questions plus per-question right/wrong feedback means attempt 2 is close to 100. Add question pools or variants, or show only the score per attempt.
- **D16: scoring formulas are missing.**
  - Theory: `theory_progress` is keyed per version, not per attempt. Nothing defines how it enters `total_score` across 3 attempts, or what happens after a version bump.
  - Scenario: curriculum's ★ to 100/70/40 mapping is not in arch.
  - Widgets: curriculum says they are graded, but arch has no widget-check action and no bucket for the score.
- **D17: unlock rules are undefined.** Missing: the "passed" threshold for the previous module; the default when a teacher never sets `opens_at`; what happens when an attempt starts before the deadline and is submitted after it.
- **D13/D15: who creates groups and teachers is unclear.** Arch puts this in `admin/groups` and `admin/teachers`, while D13 suggests "groups" is in the mini-admin/teacher area. State that admin creates groups and teachers and assigns teachers to groups.
- **D20: no one specifies the Web Audio synth** (coin/levelup/meow envelopes) or where the toggle is persisted. A synthesized meow is hard to make sound good, so prototype it early.
- **D23: two privacy gaps.**
  - There is no nickname moderation, such as a teacher rename or profanity filter.
  - Consent withdrawal anonymises the account, which conflicts with D16 because the teacher's gradebook loses the name. Legal must define the retention basis.

## (b) Cross-track inconsistencies

- **Skin slots.** Arch has `fur|hat|glasses|scarf|accessory`; 3d has `head|eyes|neck|back|tail` + `bodyColor`. Unify as `body|head|eyes|neck|back|tail`.
- **Skin storage.** Arch stores `voxel_spec jsonb`; 3d stores `modelKey` with code-registered models. Use `modelKey`, since admins can't author 3D.
- **Achievement link.** Arch has `achievements.reward_skin_id` and 3d has `skins.unlockAchievementId`. Keep exactly one FK.
- **Avatar poisoning (security, high).** 3d dedupes client-rendered avatar uploads by `specHash`. The first uploader of a given spec can put an arbitrary image in front of everyone who shares that spec, and the server can't verify pixels.
  - Fix: render server-side with a headless script/worker, or compose avatars from pre-rendered per-part layer sprites generated at build.
- **Leaderboard cache.** Arch puts the "top10 + `$me`" query in a cache keyed by group, while also saying per-user data never goes in a shared cache. Cache the group ranking only, and compute the own row outside the cache.
  - After an XP award, `revalidateTag(…,'max')` serves stale data, so the student won't see their own gain. Use `updateTag` in the action; the docs confirm it re-renders with read-your-own-writes.
- **Activity vs 3d.** Under `<Activity hidden>`, effects clean up. The docs confirm this: R3F `<Canvas>` unmounts its root, disposes the renderer, then rebuilds. 3d's "dispose geometry cache on route leave" and its LRU must handle that, and the hidden DOM canvas must not hold contexts. Spike it.
- **Scenario node types.** M1 N3 has a single "→ N5" edge, so a narration/continue node type is needed. The router must have an `иначе` default. "Cycles" must be errors, per D14; M1 and M2 are DAGs, so that's fine.
- **M1 endings.** E3's text "включая Доверие < 40" contradicts the router, where Сроки ≥ 55 with low trust lands in E2. E1 is reachable only on one exact path (Сроки = 60). Widen the margin.
- **Theory DTO.** Arch's leak test covers `correct/effects/target`, but TipTap JSON also contains answer keys for mini-questions and widgets. Add a theory projection and include it in the leak test.

## (c) Next.js 16.5 claims

All verified in `node_modules/next/dist/docs`, with no errors found:
- `proxy.ts` replaces middleware, and a `runtime` export throws.
- `cacheComponents` and `partialPrefetching` are both on in `/Users/pavel/Desktop/leadersit/next.config.ts`.
- `cookies()` outside `<Suspense>` is a build error, and `'use cache'` bans `cookies`/`headers`.
- `'use cache: private'` exists.
- `dynamic`/`runtime` segment exports are unsupported.
- GET route handlers follow the page model.
- `updateTag` is server-action-only, and the one-argument `revalidateTag` is deprecated.
- `<Activity>` hides routes and cleans up effects.
- The CSRF check compares `Origin` to `Host`/`X-Forwarded-Host`.
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `deploymentId` and `authInterrupts` all exist.
- The action body limit is 1 MB.
- Node ≥ 20.9 is required and `next lint` was removed.
- `next/dynamic` with `ssr:false` works only in Client Components.
- `PageProps<'/m/[slug]'>` excludes route groups.
- React 19.3 includes `<ViewTransition>`.

Additions:
- `export const instant = false` exists for routes that block on session reads.
- The default `'use cache'` store is in-memory (50 MB) plus disk. That's fine for a single instance, but it is lost on restart.
- Fonts: `next/font/google` downloads at build time, which may be slow or blocked from an RU VPS or CI. Prefer `next/font/local` with committed Unbounded/Onest woff2.
- Better Auth is still unverified, so run the day-1 spike.

## (d) Riskiest parts

1. Better Auth with `cacheComponents`, plus the invite and consent hooks.
2. The scenario/quiz grading integrity model: scoring formulas, attempts, deadlines and leaks.
3. The React Flow editor with validator and preview, and the TipTap custom blocks with server-checked widgets. This is the largest UI effort.
4. Voxel cats and the map on iOS/low-end devices, including the Activity lifecycle.
5. Making the avatar pipeline trustworthy.
6. Writing all M1/M2 content in time.
7. SMTP deliverability from RU, which needs SPF/DKIM.

## Build order (2026-12-03 → ~2027-02-01, about 8.5 weeks)

| Wk | Milestone |
|---|---|
| 0.5 | Fix the open decisions above: cast, Котлид colour, slots, scoring and economy numbers, answer-reveal policy. Run `impeccable init` (PRODUCT.md) and the taste-skill Design Read and dials. |
| 1 | Docker compose (pg, mailpit), Drizzle schema and migrations, Better Auth spike (sign-up with code → verify → reset), DAL and roles, `proxy.ts`. |
| 1–2 | Content Zod schemas, `graph-validate`, scenario engine, scoring, unlock, economy services and Vitest. Seed M1/M2 JSON from the curriculum. |
| 2 | Run `impeccable shape` on the map, scenario, quiz and rewards, then the world roll and direction contract. Produce OKLCH tokens, fonts and block buttons. |
| 2–3 | threejs skills (fundamentals, geometry, materials, r3f, performance): build the voxel generator, then 6–7 breeds, accessories and sockets. Decide Toon vs Lambert together with the impeccable direction. |
| 3–4 | Student flow: theory renderer, scenario player with meters, quiz, results, ledger and achievements. Build code-led following impeccable craft-floor, with the detector hook on. |
| 4 | 3D map (threejs-interaction), tiers, T0 2D fallback and the Activity lifecycle test. Wardrobe, shop and server-side avatars. |
| 4–5 | `impeccable animate` writes the motion thesis. The gsap skills implement the reward sequencer, meters, fly-to and bridge, and `motion-reviewer` checks them. Add Web Audio sounds and reduced-motion handling. |
| 5–6 | Admin: draft/publish/versions, React Flow editor with validator and preview, TipTap custom blocks, quiz editor, uploads. |
| 6–7 | Teacher area: groups, invites, schedule, progress, CSV export, resend-email help. Leaderboards. 152-FZ consent and policy page. |
| 7–8 | Playwright on mobile and desktop. Run `impeccable adapt`, `harden` (plurals), `audit` and `polish`, then the finish reviewer and documenter (DESIGN.md). Run taste §14 Pre-Flight on the landing, login and registration pages. |
| 8–8.5 | Prod VPS, TLS, backups, SMTP DNS, and a pilot with one group. Fix and ship. |

Buffer is near zero. If time runs short, cut first: the group-vs-group board, the T2 effects, the "Ночь" breed and the M2 sorting widget (fall back to quiz-style).
