## Skill process summary

**taste-skill** (`/Users/pavel/.claude/skills/taste-skill/SKILL.md`, name `design-taste-frontend`)
- Process: write a one-line "Design Read", then set three dials (VARIANCE, MOTION, DENSITY), pick a design system or name the aesthetic honestly, apply the anti-slop bans, then run the mandatory §14 Pre-Flight checklist.
- Scope: it says it is for landing pages and portfolios only. Its §13 excludes dashboards, admin, data tables and multi-step product UI.
- Defaults it would impose, with the overrides this project needs:
  - **Animation library.** It defaults to Motion; the user chose GSAP, so GSAP wins.
  - **Dark mode.** It requires dark mode on consumer pages; the user asked for a light UI, so v1 is light-only and the tokens are structured so dark can be added later.
  - **Em-dash ban.** It bans the em-dash everywhere. Russian grammar needs the тире ("Лидер — это…"), so ban dashes only in UI chrome and allow the grammatical тире in theory and scenario text. Flag this to the user.
- Rules worth keeping:
  - No eyebrows.
  - Phosphor icons only.
  - Tinted shadows.
  - One radius system.
  - Full loading, empty and error states.
  - No cream/brass palette and no AI-purple.
  - Labels above inputs.
  - `min-h-[100dvh]`.
  - No scroll listeners.

**impeccable** (`/Users/pavel/.claude/plugins/cache/impeccable/impeccable/4.11.1/skills/impeccable/`)
- **Setup:** run `scripts/impeccable context` once per session. It downloads its binary on the first run, which needs network.
- **`init`:** writes PRODUCT.md (product truth).
- **`shape`:** a discovery interview per surface.
- **new-work-world:** a list of 7 cultural candidates, then a **mandatory `concept-seed --scope direction` roll**, then a decision page. It is skipped only if a direction is pinned in quotable words. Ours is partly pinned (warm, light, voxel, cat), so it still rolls with those pins honoured.
- **Direction contract:** written into a surface brief as THESIS / OWN-WORLD / STORY / FIRST VIEWPORT / FORM / FINISH.
- **Build path:** Operate and Read surfaces are always built code-led; Persuade surfaces can be built from a comp.
- **Before every edit:** read `craft-floor.md`.
- **During and after the build:** `detect`, then the `first-viewport` capture.
- **Sub-agents:** `impeccable-finish-reviewer` runs fresh and returns ship / fix / rebuild / recapture. Then `impeccable-documenter` writes **DESIGN.md and `.impeccable/design.json` at the end, not before**. Also available: `motion-reviewer` and `asset-producer`.
- **Refine commands:** `critique`, `audit`, `polish`, `harden`, `adapt`, `animate` (which needs a motion thesis), `delight`, `typeset`, `colorize`.
- **Modes:**
  - Map: Experience.
  - Scenario, quiz, HUD: Operate in game register.
  - Theory: Read.
  - Admin and teacher area: Operate, restrained.
  - Login and landing: Persuade.

## Sequencing (no conflicts)
1. `impeccable init`: PRODUCT.md with users, 152-FZ, Russian UI, accessibility and devices.
2. taste-skill Design Read and dials, used only as constraints fed into the impeccable roll: *"Reading this as: gamified course app for Russian IT students, with a warm, playful voxel-game language, leaning toward Tailwind v4 tokens, Phosphor and GSAP."* Dials: VARIANCE 6, MOTION 6, DENSITY 4 (admin 3/2/6).
3. `impeccable shape` on the map, scenario player, quiz and reward flow, then the world roll, the decision page and the direction contract. impeccable **owns direction**.
4. Build code-led (Operate). Read craft-floor first, and turn the detector hook on (`/impeccable hooks on`).
5. `impeccable animate` writes the motion thesis, the gsap skill implements it, and `motion-reviewer` checks it.
6. `adapt` for mobile, `harden` for Russian plurals, long words and errors, `audit` for accessibility and performance, then `polish`.
7. Finish reviewer, then documenter (DESIGN.md).
8. taste §14 Pre-Flight, only on Persuade surfaces (landing, login, registration).

## Direction: "Котлид", daylight voxel
- **Watch-out:** both skills flag cream, lamplight and serif as the default for warm or child-facing work. Warmth should come from **ginger fur, wood and sun on blocks**, not from a paper background.
- **Colour strategy:** Full palette, 3-4 named roles, written as tokens in OKLCH.

| Role | Token | Approx. | Use |
|---|---|---|---|
| Ground | `--sky-50` | #EEF7F4 pale mint-sky | app background, continuous with the 3D sky |
| Surface | `--block-0` | #FFFDF8 | cards and sheets, with a tinted shadow |
| Ink | `--ink` | #2A2540 plum-navy | text (no pure black) |
| Primary | `--ginger` | #F07A2B; #B8520F for white text | the Котлид cat, primary CTA (ink label on the light tone) |
| Nature | `--grass` | #5BB450 | islands, success |
| Reward | `--coin` | #F5C12E with an ink outline | coins |
| XP | `--xp` | #2F86D6 | XP bar, level |

- **Meters:** each has its own hue, icon, label, a number from 0 to 100, and a delta chip ("+8"). Colour is never the only signal.
  - **Мораль:** coral #E2566F, heart icon.
  - **Доверие:** teal #179C86, handshake icon.
  - **Сроки:** amber #E89A1E, hourglass icon. Below 25 it turns red #C93A3A and the hourglass shakes.
- Pass every pairing through an AA contrast check before locking it.

**Typography** (next/font/google with `subsets: ['latin','cyrillic']`, which is required for preload; fonts are fetched at build time and self-hosted, so this is fine on a Russian VPS)
- **Display:** **Unbounded**, variable 200–900. It is wide and chunky, which fits the blocky look. Use it for headings, level numbers and reward titles; keep it at or below 3 words per line on mobile.
- **Text and UI:** **Onest**, variable 100–900, designed for Cyrillic. Alternate: **Golos Text**.
- **Numbers:** `tabular-nums`; check that Onest has `tnum`, and fall back to **JetBrains Mono** for counters if it does not.
- Avoid Inter, Outfit, DM Sans, Space Grotesk and Fraunces.

**Shape and material**
- One radius scale: 12px for controls and cards, 20px for sheets and modals, full rounding for chips only.
- **Pressable "block" buttons:** solid face, a same-hue darker extrusion (`box-shadow: 0 4px 0 var(--ginger-700)`), on press `translateY(4px)` with the extrusion collapsing in 100ms, plus a 1px inner highlight. This is a tinted extrusion, not a black neo-brutalist offset.
- Disabled buttons are flat with a lock icon.

## Component inventory
- **HUD:** an XP bar segmented into blocks, a level badge (voxel cube with the number), a coin counter, a sound toggle and an avatar. It stays sticky and compact, 56px on mobile.
- **Map:** the 3D voxel islands. Each island card shows the module name, state (closed with its open date / available / in progress / done with best score), the deadline and the number of attempts left. There is a **2D list fallback** ("Список модулей") for keyboard, screen readers and weak devices.
- **Theory renderers:** text with a 65ch measure, image with caption, inline mini-question, interactive widget frame, and the **"Совет кота"** callout (voxel cat portrait, ginger-tinted panel, tail motif). A progress rail shows theory completion.
- **Scenario:** a speaker-cat portrait (breed, name, role), a dialogue bubble with typewriter text that can be skipped, 2–4 **choice cards** (number key, text, no hint of the consequence), the three-meter strip with delta chips, and a node-transition beat. The end screen has a meter summary and a debrief.
- **Quiz:** question card, single or multi-select options, "Проверить", then the server verdict with an explanation, and a "Попытка N из 3" / "Тренировка" badge.
- **Rewards:** XP gain, level-up, achievement and skin-unlock sheets, each with one focal moment.
- **Leaderboard:** "В группе" / "Группы" tabs, top 10, then a sticky row with your own rank, showing nickname, voxel avatar sprite and XP.
- **Wardrobe and shop:** a 3D cat turntable with a skin grid (owned / price / "только за достижение" with a lock) and a purchase confirm.
- **Admin and teacher:** the same tokens with plain Onest, data tables, the React Flow editor and the TipTap editor. No pressable extrusion, and no Unbounded except page titles.

## Motion principles (handed to the GSAP skill)
- Durations: 100–150ms feedback, 150–300ms state change, 300–500ms overlays, 500–800ms for the one focal moment per surface (island unlock, level-up).
- Easing: `power3.out` for routine motion, `back.out(1.6)` only for rewards and pops. Content is visible by default; nothing waits more than 300ms.
- Number counters tick and meters tween, but the server result is shown before any celebration.
- Use `gsap.matchMedia()` with a `prefers-reduced-motion` branch: instant state changes and cross-fades only, no shake, no particles, and the 3D camera does not fly.
- No scroll listeners. Every timeline is cleaned up in client leaf components (`useGSAP`).

## Accessibility
- WCAG AA: 4.5:1 for text and 3:1 for large text and UI parts.
- Focus ring: 3px ink plus a 2px ginger offset, themed, never removed.
- Keyboard play: choices on keys 1–4 and Enter, quiz options use arrows and Space, Esc closes sheets, and the 3D map is skippable through the 2D list.
- `aria-live="polite"` announces meter deltas, XP and the verdict.
- Touch targets of at least 44px.
- Sound is off until the first interaction, and every sound also has a visual cue.
- No timed questions.
- Leaderboard avatars are pre-rendered sprites with alt text set to the nickname.
