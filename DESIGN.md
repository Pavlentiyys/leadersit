---
name: Котлид
description: Учебная платформа «Лидерство в IT» в мире эбру — каждое решение падает каплей в ванну и необратимо сдвигает узор.
colors:
  ink-pool: "oklch(31% 0.11 268)"
  tide: "oklch(53% 0.12 258)"
  glacial: "oklch(81% 0.045 238)"
  coral: "oklch(65% 0.165 38)"
  saffron: "oklch(79% 0.145 75)"
  rinse: "oklch(22% 0.015 285)"
  paper: "oklch(96.6% 0.012 85)"
  paper-deep: "oklch(93% 0.018 82)"
  bath: "oklch(94.5% 0.02 230)"
  ink: "oklch(25% 0.06 268)"
  ink-soft: "oklch(42% 0.05 265)"
  on-ink: "oklch(97% 0.01 85)"
  danger: "oklch(52% 0.18 28)"
  ok: "oklch(50% 0.11 160)"
typography:
  display:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "clamp(2.9rem, 6.2vw, 5.6rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "clamp(2.2rem, 4.4vw, 3.6rem)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
  narrative:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1.375
  numeral:
    fontFamily: "Alegreya, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.25
  button:
    fontFamily: "Onest, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 650
    letterSpacing: "0.01em"
rounded:
  print: "6px"
  field: "14px"
  tile: "16px"
  sheet: "18px"
  bath: "28px"
  control: "999px"
spacing:
  gutter-sm: "20px"
  gutter-md: "32px"
  gutter-lg: "48px"
  stack: "16px"
  section: "80px"
  section-lg: "112px"
  container: "90rem"
components:
  button-ink:
    backgroundColor: "{colors.ink-pool}"
    textColor: "{colors.on-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.6rem"
    height: "3.25rem"
  button-line:
    backgroundColor: "transparent"
    textColor: "{colors.ink-pool}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: "0 1.4rem"
    height: "3.25rem"
  field:
    backgroundColor: "rgba(255,255,255,0.75)"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "0 2.75rem 0 1rem"
    height: "3.25rem"
  sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "40px"
  choice:
    backgroundColor: "rgba(255,255,255,0.6)"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "14px 16px"
  choice-picked:
    backgroundColor: "{colors.ink-pool}"
    textColor: "{colors.on-ink}"
  meter-tile:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
    padding: "12px"
  pigment-chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    height: "2.5rem"
  pigment-chip-active:
    backgroundColor: "{colors.ink-pool}"
    textColor: "{colors.on-ink}"
  module-print:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.print}"
    padding: "10px 10px 16px"
---

# Design System: Котлид

## Overview

**Creative North Star: "The Marbling Bath"**

Котлид lives in ebru, Turkish paper marbling: pigment floated on thickened water, raked with a comb, and lifted onto paper in one touch. Every operation in the bath displaces all ink that came before it and cannot be undone, which is exactly what the product teaches about a team lead's decisions. The marbled field is not decoration. It owns whole regions of the screen (the hero bath at roughly half the first viewport, the auth panel, a full indigo band on the landing) and it is generated live by a mathematical marbling engine (radial drop displacement, tines, waves, satellite spatter, hairline paper-coloured veins where pigments meet), seeded so any sheet is reproducible.

Around the bath sits warm sized paper: a light, faintly fibrous ground (an inline SVG noise layer, no raster) carrying calm content. Text and actions are written in the darkest pigment, indigo "ink pool"; coral is the drop of attention (focus, caret, active markers, numerals); saffron and tide fill out the pigment set. Density is generous and editorial: big calligraphic Alegreya headlines, one clear action per region, paper sheets resting over the marbled field with a soft indigo-tinted lift.

The mood is warm, light and playful (a user-pinned commitment), held together by one physical craft rather than by mascot cuteness. The tuxedo cat is drawn in the same blocky, crisp-edged grammar as the voxel 3D cats, and its tail is the comb that rakes the bath.

**Key Characteristics:**
- A live, engine-generated marbling field owns large regions of every first viewport; content sits on paper beside or above it.
- Indigo ink pool for text and primary action; coral as the attention drop; saffron, tide, glacial as supporting pigments.
- Concentric rings (the trace of a dropped pigment) are the icon, marker and logo language.
- Pill actions and soft 14–18px sheet corners; nothing sharp-cornered except the voxel cat.
- Motion only displaces outward from a drop; nothing fades out of existence.

## Colors

A pigment palette on warm paper: one deep indigo carries almost all text and action, one coral drop carries attention, and the rest of the pigments live mainly inside the marbled sheets.

### Primary
- **Ink Pool Indigo** (ink-pool): the primary action fill (marbled pill buttons), wordmark, h2 headlines, active pigment chip, picked scenario choice, link emphasis, and the dominant pigment of every marbled sheet. Also the canvas ground of the drenched indigo band.

### Secondary
- **Coral Drop** (coral): the attention pigment. Focus outlines, field focus halos, the filled ring marker inside fields in use, the text caret, module numerals, ring-language feature icons, list markers, the centre of the Kotlid mark. Owns the **Мораль** meter.
- **Saffron** (saffron): warmth and time. Owns the **Сроки** meter; the cat's eyes; text selection tint (at 55%); the draft-notice border and wash on legal pages.

### Tertiary
- **Tide Blue** (tide): the second ring of the mark, scrollbar thumb, mid-tone pigment in sheets.
- **Glacial** (glacial): pale pigment in sheets and the hairline vein colour inside the marbled button fill.
- **Rinse** (rinse): near-black "wash" reserved for the tuxedo cat's coat and as a deep pigment inside the display-lettering sheet.

### Neutral
- **Sized Paper** (paper): page ground (with fibre grain), every content sheet, module prints, meter tiles, translucent overlays on the bath (95%). Its hex mirror (#f6f2ea) is the theme colour.
- **Deep Paper** (paper-deep): alternate section band (at 60%) and scrollbar track.
- **Bath Water** (bath): the empty water of an interactive bath before pigment covers it.
- **Ink** (ink): body text and labels.
- **Soft Ink** (ink-soft): secondary text, hints, captions, subtitles, footer.
- **On Ink** (on-ink): text on indigo fills.
- **Danger** (danger) / **Ok** (ok): form errors and invalid borders; success alerts and positive meter deltas. Always paired with an icon and text.

### Named Rules
**The Pigment-Is-Meaning Rule.** The three scenario meters each own one pigment, everywhere and forever: Мораль = coral, Доверие = ink pool, Сроки = saffron. A meter is never recoloured, and those pigments are never used to mean a different meter.

**The Canvas Mirror Rule.** OKLCH in `globals.css` is the source of truth. Canvas code reads the hex mirror in `src/components/ebru/pigments.ts`; any change to a pigment updates both in the same commit.

**The No-Gradient Rule.** Marbled fills come only from the ebru engine (`--marble-ink`, `--marble-text`). Until a sheet is generated, the fallback is solid ink pool, never a CSS gradient.

## Typography

**Display Font:** Alegreya (with Georgia, serif)
**Body Font:** Onest (with system-ui, sans-serif)

**Character:** A calligraphic, old-style Cyrillic serif for the voice of the story (headlines, scene prose, numerals) against a clean, round grotesque for everything the student operates. Both are self-hosted at build time via `next/font`; no runtime font requests.

### Hierarchy
- **Display** (700, clamp(2.9rem, 6.2vw, 5.6rem), 0.95): the landing hero line only, with marbled lettering. Auth titles use the same treatment at clamp(2.2rem, 4vw, 3rem), 1.02.
- **Headline** (800, clamp(2.2rem, 4.4vw, 3.6rem), 1.02, -0.02em): section headings in ink pool; balanced wrapping.
- **Title** (700, 1.5rem; 1.25rem and 1.125rem on small cards): sub-sections, feature names, module titles.
- **Narrative** (400, 1.75rem, snug): scenario prose, the in-world voice of a scene.
- **Numeral** (700, 1.875rem, tabular): meter values and module numbers (coral on prints).
- **Body** (400, 1.125rem, 1.625): section copy, capped at about 36–44rem; legal prose at 1.075rem / 1.7.
- **Label** (600, 0.875rem): field labels, chips, captions. Sentence case.

### Named Rules
**The Two Voices Rule.** Alegreya speaks for the world (headlines, scenes, numbers); Onest runs the interface (labels, buttons, fields, body). Never set a button or label in Alegreya, never set a headline in Onest.

**The Marble Lettering Rule.** Marbled display lettering (a dark ink sheet with coral veins clipped to the glyphs) is reserved for the single page-level h1. Everything below it is solid ink pool.

## Layout

A centred container (max 90rem) with gutters of 20px on phones, 32px from 640px and 48px from 1024px. Sections breathe at 80px vertical padding, 112px from 640px. The first viewport is an asymmetric split: text and the working action on the left (about 0.85fr), the live bath on the right (about 1.15fr) bleeding to the right viewport edge with only its left corners rounded; on phones the bath moves first at about 42dvh and runs edge to edge. Auth screens repeat the split: a marbled panel (a 9–11rem strip on phones, the full left column from 1024px) beside a single-task form column capped at 28rem. Content blocks stack at 16px inside forms, 24–40px between groups. Module prints form a horizontal snap-scroller on phones and a 2- then 4-column grid above.

**The Edge-Bleed Rule.** The bath touches at least one viewport edge on the first screen; it is a region of the page, not a framed picture.

## Elevation & Depth

Depth is physical: paper resting on water. Surfaces are flat paper at rest; a sheet lifted off or laid over the bath carries a soft, indigo-tinted two-part shadow. Buttons carry their own pigment lift. There are no neutral grey shadows and no hard offset shadows.

### Shadow Vocabulary
- **Sheet** (`0 1px 1px oklch(31% 0.11 268 / 0.06), 0 10px 30px -12px oklch(31% 0.11 268 / 0.28)`): every paper sheet, meter tile, module print, the hero bath, and the pigment chip tray.
- **Pill lift** (`0 1px 0 oklch(100% 0 0 / 0.18) inset, 0 8px 20px -10px oklch(31% 0.11 268 / 0.7)`): the ink button at rest; on hover it adds a 4px coral ring at 35%.
- **Cat cast** (`drop-shadow(0 8px 14px rgba(27,43,102,0.35))`): the mascot sitting on the edge of a bath.

### Named Rules
**The Paper-On-Water Rule.** Only paper lifts. A shadow means "this is a sheet over the bath"; plain paper sections never get one.

## Shapes

Rounded, soft and drop-born. Actions and chips are full pills (999px). Fields round at 14px, alert and choice tiles at 16px, content sheets at 18px, the hero bath at 28px (36px on its left edge at desktop). Module prints are the exception that proves the material: near-square paper (6px outer, 3px image) with a slight hand-laid tilt between -1.2 and +1.2 degrees. Borders are 1.5px ink-pool strokes at 25–40% alpha. The circle and its concentric rings recur everywhere: the logo is five nested discs, field markers are rings that fill coral when in use, numbered choices sit in ring badges. The tuxedo cat alone is pixel-square (crisp edges), matching the voxel cats.

## Components

### Buttons
Marbled pills: tactile, inked, unmistakably the one thing to press.
- **Shape:** full pill (999px), 52px tall (44px in the header).
- **Ink (primary):** a combed indigo marbled sheet with glacial veins over ink pool, on-ink text, 650 weight. Hover rises 1px and adds a coral halo; press sinks 1px and scales to 0.99; disabled drops to 55% opacity with a progress cursor and the label «Секунду…».
- **Line (secondary):** transparent with a 1.5px ink-pool stroke and ink-pool text; hover washes in ink pool at 6%.
- **Text links:** underlined at 0.22em offset, 1.5px thickness; emphasis links are 600 weight ink pool.

### Chips
- **Pigment chips:** a 40px pill holding a 28px pigment disc with a paper ring inside, then the meter name. Idle: ink text, ink-pool 8% wash on hover. Active (`aria-pressed`): ink pool fill, on-ink text. They sit together in a paper tray at 95% with the sheet shadow.

### Cards / Containers
- **Corner Style:** 18px sheets, 16px tiles.
- **Background:** paper.
- **Shadow Strategy:** the Sheet shadow (see Elevation).
- **Border:** none on sheets; 1.5px ink-pool strokes on choice tiles.
- **Internal Padding:** 24–40px on sheets, 12px on meter tiles.

### Inputs / Fields
- **Style:** 52px tall, 14px radius, white at 75% over paper, 1.5px ink-pool stroke at 35% (60% on hover), a ring marker at the right edge.
- **Focus:** stroke turns solid ink pool with a 4px coral halo at 30%; the ring marker fills coral. The marker also stays coral once the field holds a value.
- **Error:** danger border and danger ring, plus a danger message with a filled warning icon beneath. Labels sit above in 600 sentence case; hints in soft ink.

### Navigation
- **Style:** wordmark (ring mark plus Alegreya 800 «Котлид») at left; anchor links as quiet pills (0.95rem, 500, ink-pool 6% wash on hover) hidden below 768px; a line button «Войти» always visible. The footer is a single hairline row in soft ink.

### Ebru Bath (signature)
A canvas running the marbling engine. Static baths render a seeded finished sheet in one of three styles: **rings** (concentric drop fields with loose stylus strokes), **combed** (taraklı: alternating parallel tines plus a cross wave) or **stone** (battal: crowded stones). Interactive baths take a tap or Enter as a drop of the selected pigment (grows over 520ms with a quartic ease-out, every existing ink pushed outward) and a drag as a comb stroke. Under reduced motion, drops land instantly. Drops are irreversible: there is no undo, only «Новый лист».

### Scenario Choice and Meters (signature)
Choices are full-width 16px tiles with a numbered ring badge; picking one inks the tile in ink pool and dims the rest to 40%. Each effect lands in the scene's bath as a drop (gains in the meter's pigment, losses as bare paper pushing ink away). Meter tiles show icon, name, a tabular Alegreya value, a signed delta in ok/danger, and a 6px rounded bar in the meter's pigment: colour is never the only signal.

### Module Print (signature)
A marbled sheet lifted onto paper: 4:3 image, coral numeral plus Alegreya title, a soft-ink status line. Unopened modules show their sheet at 55% («в ванне»).

## Do's and Don'ts

### Do:
- **Do** let a live or generated marbled field own a large region of every first viewport, touching the viewport edge.
- **Do** generate every marbled surface with the ebru engine from a seed, so the same seed always produces the same sheet.
- **Do** keep Мораль = coral, Доверие = ink pool, Сроки = saffron in every meter, chart and pigment control.
- **Do** draw icons, markers and progress from concentric rings and rake lines (the ring-language set in `brand.tsx`), stroked in currentColor at 2.2–2.4 on a 32 grid.
- **Do** focus with coral: a 3px coral outline at 3px offset, or the 4px coral halo on fields.
- **Do** draw cats in the blocky voxel grammar: crisp-edged rects in 2D, voxel models on 3D surfaces (map, wardrobe, scenario portraits).
- **Do** move ink only outward from a drop; under reduced motion, land drops instantly.

### Don't:
- **Don't** use CSS gradients as a stand-in for marbling; fall back to solid ink pool.
- **Don't** fade, dissolve or undo ink in the bath; nothing disappears, it only shifts.
- **Don't** use neutral grey or hard offset shadows; lift is always the soft indigo sheet shadow.
- **Don't** set buttons, labels or fields in Alegreya, or headlines in Onest.
- **Don't** put marbled lettering on anything below the page h1.
- **Don't** load fonts, images or scripts from third-party origins at runtime.
