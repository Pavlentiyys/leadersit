## 1. Packages and mounting the 3D in Next 16

**Runtime:** `three`, `@react-three/fiber` (v9, React 19), `@react-three/drei`, `gsap`, `@gsap/react`, `zustand` (a small store that connects the DOM UI and the canvas), `maath` (optional damp/easing helpers), `detect-gpu` (optional device tier).
**Dev:** `@types/three`, `r3f-perf` (dev overlay only).
GSAP bonus plugins are free now. `Physics2DPlugin` handles the coin burst and `CustomEase` the "toy" bounce curves.

**Mounting** (from `node_modules/next/dist/docs/app/guides/lazy-loading.md` and `single-page-applications.md`):
- `next/dynamic` with `ssr:false` is only allowed in Client Components. It throws in Server Components.
- Structure:
  - `app/(student)/map/page.tsx` is a Server Component. It fetches progress and passes plain props.
  - It renders `components/three/WorldMapLazy.tsx` (`'use client'`), which does `dynamic(() => import('./WorldMapCanvas'), { ssr:false, loading: MapSkeleton })`. This gives a separate chunk, and three never runs on the server.
  - `WorldMapCanvas.tsx` (`'use client'`) holds the `<Canvas>`.
- The skeleton is the static map image, so there is no layout shift or hydration mismatch.
- Wrap it in a `position:relative` box with a fixed height.
- Known issues from the skills docs:
  - `<Html>` comes up empty when it mounts in the same commit as the Canvas. Always pass the `portal={overlayRef}` overlay div.
  - `shadows={true}` gives a PCFSoft deprecation warning. Use `"percentage"`, or better, no shadow maps at all.
  - Fiber 9.8 logs a `THREE.Clock` deprecation warning. It is noise; ignore it.
- Route transitions use React 19.3's built-in `<ViewTransition>` (`docs/app/guides/view-transitions.md`). GSAP handles choreography inside a page.

## 2. Procedural voxel cat generator

**Spec** (TypeScript, deterministic, hashable):
```ts
type CatSpec = {
  breed: BreedId; seed: number;
  body: { len: number; height: number; width: number; chubby: 0|1|2 };
  head: { size: number; muzzle: 'flat'|'short'|'long'; cheeks: boolean };
  ears: 'pointy'|'tufted'|'round-small'|'huge-bat'|'folded';
  tail: { len: number; fluff: 0|1|2; curl: number };
  legs: { len: number };
  fur: { base: Hex; secondary: Hex; belly: Hex; nose: Hex; eye: Hex;
         pattern: 'solid'|'tabby'|'tuxedo'|'colorpoint'|'bicolor'|'hairless' };
  slots: Partial<Record<'head'|'eyes'|'neck'|'back'|'tail', AccessoryId>>;
  bodyColor?: PaletteSkinId; // replaces the fur palette
};
```

**Build pipeline:**
1. `spec → VoxelPart[]`. Each part is a list of boxes `{x,y,z,w,h,d,colorKey}`, written as integer-grid rules per part. The pattern function maps (part, voxel position) to a colorKey: tabby stripes run along y, colorpoint darkens the extremities, tuxedo makes chest and paws white.
2. Each **rigid part** (body, head, earL/R, tail ×3 segments, leg ×4, accessory) becomes one geometry. Do this with `BoxGeometry` per box, a `color` attribute baked from the palette, then `BufferGeometryUtils.mergeGeometries`. Do not pass `mergeVertices`, so normals stay flat.
3. Each part is a `<mesh>` under a pivot `<group>`: about 12 meshes per cat, under 3k triangles.
4. **One shared material** for every cat and island: `MeshLambertMaterial({ vertexColors:true })`. A `MeshToonMaterial` with a 3-step `gradientMap` (NearestFilter) is the "cozier" option; decide during the design pass. No textures.
5. Cache by `hash(spec)` in an LRU. Recoloring (a body-color skin) rewrites the `color` attribute and sets `needsUpdate`, so no new program compiles.

Use InstancedMesh only for scenery repeats (trees, rocks, coins), not for cat cubes.

**Accessories** are voxel models in the same box-list format, registered in code (`accessories/*.ts`). Each declares a `slot` and an offset relative to a named **socket** `Object3D` on the cat: `sock_head`, `sock_eyes`, `sock_neck`, `sock_back`, `sock_tail`. The DB stores skin metadata only (id, slot, price, rarity, `modelKey`, `unlockAchievementId`). Admins cannot author new 3D models in v1.

**Face:** eye and mouth voxel sets live in the head part as swappable sub-meshes (`eyesOpen`, `eyesHappy ^^`, `eyesSad`, `mouthO`). Blink by scaling the eyes' y.

**Emotions:** `idle | happy | sad | thinking | talking | surprised`.
- `useFrame` reads `emotionRef` and applies a damped target pose (`MathUtils.damp`):
  - idle: breathing bob, tail sway, ear twitch, random blink
  - sad: ears down, tail low, head tilt
  - thinking: paw-to-chin pose, head tilt, a "…" voxel bubble
  - talking: jaw/mouth toggle at about 8 Hz while a line is "typing"
- One-shots (`hop`, `spin`, `nod`, `shock`) are GSAP timelines on the pivot refs. See §4.

**Breeds** (team cats in scenarios):

| Id | Name / role | Distinctive build |
|---|---|---|
| `kotlid` | **Котлид**, mascot and narrator | Grey-blue tabby with a white chest and amber eyes, orange "lead" scarf as the default neck slot; balanced proportions |
| `mainecoon` | **Борис**, senior dev | Large (body 1.3×), tufted lynx ears, mane voxels on the neck, fluff-2 tail, brown tabby |
| `sphynx` | **Луна**, QA | Hairless pink-beige with wrinkle stripes, huge bat ears, slim, long legs, magnifier accessory |
| `ginger` | **Пиксель**, junior | Kitten: head ratio 0.6, short legs, orange tabby, stubby tail, big eyes |
| `british` | **Граф**, client/stakeholder | Round, chubby-2, grey-blue solid, small round ears, copper eyes, tie |
| `siamese` | **Сая**, designer/PM | Cream colorpoint (dark face, ears, paws, tail), blue eyes, slender |
| `black` *(optional)* | **Ночь**, DevOps | Solid black, yellow eyes, hoodie back slot |

## 3. World map

- **Layout:** 8 islands along an S-curve path over a stylized water plane (flat shading with a slow vertex wave on high tier only).
- **Island meshes:** each island is a seeded heightmap voxel grid run through a **culled-face mesher** (only exposed faces are emitted). That gives one geometry per island, about 2–6k triangles.
- **Landmarks per module:** M1 is a weathervane/compass tower (leadership styles); M2 is two chairs at a table (1:1). Decor (trees, rocks) is one InstancedMesh per type for the whole map.
- **States:**
  - **locked:** a desaturated color attribute precomputed at build time, plus voxel clouds, a padlock and the open-date label ("Откроется 12 фев").
  - **open:** full color, bobbing flag, a pulsing ring under the island.
  - **completed:** a gold-star flag and the score badge (`Html` label).
  - A bridge "builds" plank-by-plank between islands when the next one unlocks (GSAP stagger on `scale.y`).
- **Camera:** perspective with fov ~35 and a fixed isometric-ish angle, using drei `CameraControls`.
  - Clamp pan to the map bounds and zoom to a range.
  - Disable rotation on touch. One-finger pan, pinch zoom.
  - **Fly-to:** a GSAP timeline tweens a proxy `{px,py,pz,tx,ty,tz}`, calls `controls.setLookAt(...proxy, false)` in `onUpdate`, and calls `invalidate()`. This keeps the camera on the same timeline as the module panel slide-in.
- **Picking:**
  - Each island has an invisible enlarged hit box (`visible={false}` won't raycast, so use `material-opacity 0` + `depthWrite false`, or a custom `raycast` on the group).
  - `onClick` fires only if `e.delta < 8` px, so a drag is not a tap.
  - `onPointerOver` sets the cursor and a hover lift (GSAP `y +0.3`).
  - `touch-action:none` only on the canvas.
- **Accessibility:** a real DOM list of the 8 modules (buttons with state and date) mirrors the map. Keyboard focus drives the fly-to, and screen readers use the DOM list. 3D is never the only way to navigate.

## 4. GSAP vs `useFrame`

| GSAP (`useGSAP`, scoped, auto-revert) | `useFrame` |
|---|---|
| In-page choreography; route changes use `<ViewTransition>` | Idle loops: breathing, tail, blink, flag sway, water |
| XP counter: tween `{v}` with `snap`, `onUpdate` writes `textContent` (no React state) | Emotion pose damping |
| Level-up modal, achievement toast (slide + squash) | Hover lift easing (or GSAP, either works) |
| Coin burst: Physics2D coins fly to the wallet icon; a timeline callback plays the Web Audio "coin" per coin | |
| Scenario meters: `scaleX` with elastic ease, a floating ±delta chip, red shake when a meter is critical | |
| Three props: camera fly-to, cat `hop`/`spin`, bridge build, island unlock pop. Always call `invalidate()` in `onUpdate` | |

- **Reward sequencer:** a server action returns `{xpDelta, coins, levelUp, achievements[]}`. A zustand `fxQueue` turns that into one GSAP master timeline: meters → XP count → coins → 3D cat hop → level-up → toasts. Queueing prevents overlap.
- **Never** `setState` inside `useFrame`.
- Use `useGSAP(() => …, { scope, dependencies })` with `contextSafe` for click handlers. It survives StrictMode double-mount.

## 5. Adaptive performance

- **Tier on mount** (cached in localStorage, user override in settings "Упрощённая графика"):
  - **T0:** no WebGL2, `deviceMemory ≤ 2`, or detect-gpu tier 0. No canvas at all: pre-rendered WebP map plus an SVG hotspot overlay, the same DOM list, cats as snapshot images.
  - **T1:** `dpr 1`, `antialias:false`, no water wave, idle loops off except blink, `frameloop="demand"`.
  - **T2:** `dpr [1,2]`, `<ContactShadows frames={1}>` (baked once), idle loops on.
- **`<PerformanceMonitor>`:** `onDecline` → state `dpr=1`. `onFallback` → drop a tier. If T1 still declines, show a toast offering the 2D map. Do not combine it with `AdaptiveDpr` in the same Canvas, because they conflict (per the skill docs).
- **Frameloop:** `"demand"` by default. An `useAnimating()` ref-count switches `setFrameloop('always')` while any idle loop, GSAP tween or controls drag is active, and back to demand afterwards.
- **Pause** via IntersectionObserver plus `visibilitychange` → `setFrameloop('never')`.
- **Context loss:** handle `webglcontextlost` by falling back to T0.
- **Reduced motion** (OS setting OR app setting):
  - `gsap.matchMedia()` with `{reduce:'(prefers-reduced-motion: reduce)'}` gives cross-fades, duration ≤0.2s and no stagger.
  - The camera cuts with a fade instead of flying; no Physics2D (coins just count up).
  - In 3D, idle loops and hops are off and only emotion poses snap; demand frameloop.

## 6. Wardrobe and avatars: recommendation

- **Wardrobe:** one Canvas with one cat, drei `PresentationControls` turntable, frameloop `always` while open. Equipping plays a GSAP hop plus a voxel puff, and a rare skin adds a sparkle.
- **Leaderboard, profile and teacher lists:** **pre-rendered snapshots**. Not one canvas per row, and not `View`.
  - On "Сохранить образ", render a 256×256 portrait offscreen (same renderer, `preserveDrawingBuffer` render target → `toBlob` WebP).
  - Upload it. The server validates the spec, computes `specHash`, re-encodes with `sharp`, and stores `avatars/{specHash}.webp`. Avatars are deduped across students.
  - Lists use a plain `<img>`. There is no WebGL-context limit (~16) and it costs nothing on T0 phones. A missing file falls back to the breed silhouette.
- **Scenario screen:** one canvas with drei `<View>` portraits for the 2–4 cats in the scene, using the `talking`/emotion states. T0 uses snapshots.

## 7. Risks and budgets

- **Budgets:**
  - Map T2: ≤60 draw calls, ≤150k triangles. Map T1: ≤40 calls, ≤60k triangles.
  - Per cat: ≤12 calls, ≤3k triangles. Textures ≈0 (vertex colors).
  - 60 fps on a mid phone, first 3D frame under 2.5s on 4G.
- **Bundle:**
  - three + fiber + drei (tree-shaken named imports) ≈ 200–250 KB gz, loaded **only** on `/map`, `/wardrobe` and the scenario route via `dynamic`.
  - gsap + @gsap/react ≈ 30 KB gz, plus plugins only where used.
  - Admin and teacher bundles must not import `components/three/**`. Enforce with an ESLint `no-restricted-imports` rule and check with the bundle analyzer at build.
- **Risks:**
  - iOS Safari memory and context loss: covered by the T0 fallback and by disposing the geometry cache on route leave.
  - GSAP tweening three objects without `invalidate()` under demand looks frozen.
  - Merged-geometry culling is all-or-nothing, so merge per island and per part, not per scene.
  - drei `Html` portal bug.
  - Hydration: the skeleton must be identical on server and client.
  - Touch vs page scroll conflicts.
  - Generator determinism: unit-test voxel counts and hashes per breed. Visual-snapshot the map per tier with Playwright `?tier=0|1|2`.
  - Toon vs Lambert must be decided early, because it changes the palette tuning of every voxel color.

I found no Next.js issues worth reporting, so I skipped the feedback step from AGENTS.md.
