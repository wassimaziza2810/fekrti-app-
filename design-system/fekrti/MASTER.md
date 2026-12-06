# Fekrti / فكرتي — Design System (MASTER)

> Source of truth for every screen. Page overrides go in `pages/<page>.md`.
> Note: the ui-ux-pro-max search database is not shipped with this install, so this file was authored
> from the brief + the frontend-design process + ui-ux-pro-max priority rules (not from a database match).

## Subject, audience, job
- **Subject:** a Tunisian matchmaking platform: people with an idea (porteurs) meet people with capital (investisseurs).
- **Audience:** young Tunisian founders on phones (often Arabic/Derja first), and investors / business angels on laptops (French first).
- **Primary job:** make an idea look credible, and make credibility easy to judge.

## Concept: "La graine" (the seed)
An idea is a seed; funding makes it grow. The logo is a lightbulb whose filament is a sprouting seed.
The one geometric signature is the **8-point star (khatam)** from Tunisian zellige and Kairouan carpets, used
sparingly: logo spark, podium medals, empty states, the Passport card watermark. Never as wallpaper.

Two worlds share one brand:

| | **L'Atelier** (owner) | **Le Radar** (investor) |
|---|---|---|
| Feel | warm workshop, handmade, encouraging | trading desk, crisp, data first |
| Surface | `sand-50` paper, `sand-100` cards | `navy-950` / `navy-900` panels, white cards inside |
| Accent | `terracotta-500` actions, `emerald-600` success | `emerald-400` signals, `gold-400` rank |
| Radius | `rounded-2xl` cards, `rounded-full` pills | `rounded-xl` cards, `rounded-lg` chips |
| Numbers | friendly, large | `tabular-nums`, aligned, small labels |

## Color tokens (Tailwind only — never raw hex in components)
| Token | Hex | Role |
|---|---|---|
| `navy-950` | #071428 | Radar background, footer |
| `navy-900` | #0C1E3C | Brand primary, headings on light |
| `navy-700` | #1B3F78 | Links, focus ring on light |
| `navy-100` | #E3EAF5 | Subtle fills |
| `emerald-600` | #0B7F57 | Success, CTA on light (white text 4.9:1) |
| `emerald-400` | #2FC48A | Signals on navy (on navy-950: 8.6:1) |
| `sand-50` | #FBF7EF | Atelier page |
| `sand-200` | #EBDCB9 | Basic plan badge, dividers in Atelier |
| `terracotta-600` | #A8452C | Owner CTA (white text 5.6:1) |
| `terracotta-500` | #C2583C | Owner accents, icons |
| `gold-400` | #D8B04A | Pro+ edge, podium gold |
| `ink-900` | #13171F | Body text on light |
| `ink-600` | #4A5263 | Secondary text (7.4:1 on white) |

Plan badges: **Basic** = sand-200 / ink-900, **Pro** = emerald-600 / white, **Pro+** = navy-900 / white with a 1px `gold-400` edge and a small khatam star.

## Typography
- **Inter Variable** (FR/EN), **Cairo Variable** (AR). Switching language swaps `font-sans` via `html[lang=ar]`.
- Scale (px): 12 · 14 · 16 (body) · 18 · 20 · 24 · 30 · 38 · 48 · 60. Body line-height 1.6 (1.75 in Arabic).
- Display: weight 650, tracking −0.02em (no negative tracking in Arabic). Money: `tabular-nums`.
- Line length ≤ 70ch. Sentence case everywhere. No ALL-CAPS eyebrows, no one-word colored highlights.

## Layout
- Mobile first. Container `max-w-6xl px-4 sm:px-6`. Breakpoints: 375 / 768 / 1280 tested.
- Only logical utilities: `ms- me- ps- pe- start- end- text-start`. Directional icons get `rtl:-scale-x-100`.
- Section rhythm: `py-16 md:py-24`. Hero is left (start) aligned; data views are start aligned.
- Bento (Atelier): 12-col grid on lg, Passport spans 7 cols × 2 rows; stacked cards + sticky chip menu on mobile.
- Mobile bottom nav ≤ 5 items, 64px tall, safe-area padding.

## Motion (framer-motion)
- 150–300ms; enter `easeOut` 240ms, exit 160ms. Springs only for the podium and the Passport flip.
- One orchestrated moment per page (hero load or a signature reveal). Section reveals: opacity + 12px, once.
- `useReducedMotion()` → no transforms, opacity only or none.

## Signature moments (where boldness is spent)
Passport flip · podium · launch countdown track · confetti on launch · locked/unlocked message room · "IN" pulse · plan badge finishes.
Everything around them stays quiet.

## Quality floor
Contrast ≥ 4.5:1 · tap targets ≥ 44px · visible `focus-visible` ring (`ring-2 ring-navy-700` / `ring-emerald-400` on dark) ·
modals trap focus + Esc · skeletons for loading · empty states with one CTA · toasts for feedback · errors under the field ·
lucide icons only, `aria-hidden` when decorative, `aria-label` on icon-only buttons · no horizontal scroll from 320px.

## Copy voice
Plain verbs, active voice, sentence case. A button says what happens ("Lancer le projet", not "Valider").
Arabic UI in Tunisian Derja («مرحبا بيك», «عندك فكرة؟»); legal and RNE text in Modern Standard Arabic.
Errors say what happened and how to fix it; they don't apologize.

## Anti-patterns (rejected)
Cream + clay serif template look · identical card grids with one radius and grey shadows · gradient washes ·
`→` appended to button text · monospace data labels · scattered fade-ups on every card · emoji as icons.

## Mirror studio layer (2026 redesign)
The public identity is now a polished chrome studio on top of the seed story (the orb keeps the khatam).
- **Tokens added:** `chrome-50…950` (brushed steel surfaces, dark stages), `iris-300…700` (iridescent violet/ice accents).
- **Surfaces:** every white rounded surface in `<main>` is a mirror plate — brushed sheen, white rim, cursor spotlight; dark panels get an iridescent wash and a deep reflection shadow.
- **Type:** headlines on dark stages use `.display-chrome` (animated silver gradient). Body copy keeps the ink scale.
- **3D:** `components/ChromeScene.jsx` — CSS-3D chrome orb with three orbiting rings and a floor light pool (no WebGL). Decorative only, aria-hidden, flat under reduced motion.
- **Motion:** page transitions (fade + 12px rise) in both layouts, iridescent ambient drift, motion-graphics ticker under the hero, tilt + sheen on interactive cards.
- **Buttons:** digital lavender primary (`btn-primary`), persimmon owner, quiet lavender glass investor (ink label) — 48px tall, fully rounded, gloss + shine sweep, all labels ≥ 4.5:1.
- The khatam stays the only geometric signature; no gradient washes behind body text, no emoji icons, contrast ≥ 4.5:1.

## 2026 palette (current)
The gold / navy / royal-green and the lavender / fuchsia layer are both retired. The brand now uses one cool system: glacial white paper, cobalt azure as the primary, ice cyan as the accent, deep ocean teal-blue for the warm counterpoint.
- **Tokens:** `mist-50…400` (cool white and blue-grey), `azure-50…950` (cobalt azure → deep blue), `ice-100…700` (glacial cyan), `ocean-50…900` (deep teal-blue). Shadows: `glow-azure`, `glow-ice`, `glow-ocean`, `glow-mist`.
- **Type:** `.display-brand` (ink → azure → ocean) for hero headlines, `.display-accent` (azure gradient) for decorative numerals only. Never gradient body copy.
- **Accents:** `.accent-hairline` rules, `.accent-edge` inset gradient borders (hero project card, Pro+ plan), `.accent-chip` ranking pills, `.accent-glow` for the khatam star. One accent per cluster.
- **Retired:** `gold-*` (still used only as an in-app "pending / attention" status tint), `navy`, `emerald` and `aurora` remain for legacy app interiors — new public surfaces must not use them.
- **Buttons contrast:** azure white 5.3:1 min, ocean white 4.5:1 min, ice glass with ink label 13.9:1.
