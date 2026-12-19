---
name: Macro Longevity
description: "A calm, evidence-based Singapore reference for longevity habits and health markers."
colors:
  paper: "#F4F0E8"
  paper-deep: "#ECE7DD"
  ink: "#1E2523"
  ink-muted: "#5A625E"
  hairline: "#D7D0C4"
  signal: "#1D5C4F"
  signal-wash: "#C9DDD4"
  ochre: "#7D5216"
  ochre-wash: "#E8DCC4"
  oxide: "#8B3529"
  oxide-wash: "#EBD4CE"
  indigo: "#2F4B73"
  indigo-wash: "#D4DDE9"
  night: "#141A1D"
  night-raised: "#1B2327"
  night-ink: "#EAE6DD"
  night-muted: "#A6AEA9"
  night-hairline: "#2C373C"
  night-signal: "#86C9B7"
  night-selection: "#2A4441"
  night-ochre: "#D7AD6E"
  night-ochre-wash: "#332919"
  night-oxide: "#E29285"
  night-oxide-wash: "#3B221E"
  night-indigo: "#9AB6E0"
  night-indigo-wash: "#1F2B3D"
typography:
  wordmark:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.015em"
  display:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "2.25rem"
    fontWeight: 500
    lineHeight: 1.04
    letterSpacing: "-0.024em"
  lede:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  stat-value:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.02em"
  stat-label:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.06em"
  pillar-title:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.012em"
  pillar-value:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  pillar-value-small:
    fontFamily: '"Newsreader", Georgia, serif'
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  pillar-focus:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.38
    letterSpacing: "0em"
  horizon-label:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.08em"
  index:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.04em"
  meta:
    fontFamily: '"Public Sans", system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0.01em"
  md:
    wordmark:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "1.3125rem"
      fontWeight: 600
      lineHeight: 1.1
      letterSpacing: "-0.015em"
    display:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "3.375rem"
      fontWeight: 500
      lineHeight: 1
      letterSpacing: "-0.028em"
    lede:
      fontFamily: '"Public Sans", system-ui, sans-serif'
      fontSize: "0.9375rem"
      fontWeight: 400
      lineHeight: 1.45
      letterSpacing: "0em"
    stat-value:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "2.25rem"
      fontWeight: 500
      lineHeight: 0.95
      letterSpacing: "-0.022em"
    pillar-title:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "1.1875rem"
      fontWeight: 600
      lineHeight: 1.15
      letterSpacing: "-0.014em"
    pillar-value:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "1.625rem"
      fontWeight: 500
      lineHeight: 1.05
      letterSpacing: "-0.02em"
    pillar-value-small:
      fontFamily: '"Newsreader", Georgia, serif'
      fontSize: "1.25rem"
      fontWeight: 500
      lineHeight: 1.15
      letterSpacing: "-0.012em"
    pillar-focus:
      fontFamily: '"Public Sans", system-ui, sans-serif'
      fontSize: "0.9375rem"
      fontWeight: 400
      lineHeight: 1.38
      letterSpacing: "0em"
rounded:
  xs: "2px"
  round: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "10": "40px"
components:
  theme-toggle:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.xs}"
    width: "44px"
    height: "44px"
  theme-toggle-hover:
    backgroundColor: "{colors.paper-deep}"
  theme-toggle-active:
    backgroundColor: "{colors.hairline}"
  wordmark:
    textColor: "{colors.ink}"
    typography: "{typography.wordmark}"
    height: "44px"
  stat-ribbon:
    textColor: "{colors.ink}"
    typography: "{typography.stat-value}"
    borderColor: "{colors.hairline}"
  pillar-row:
    textColor: "{colors.ink}"
    typography: "{typography.pillar-title}"
    minHeight: "48px"
  marker-panel:
    textColor: "{colors.ink}"
    typography: "{typography.stat-label}"
    borderColor: "{colors.hairline}"
  reading-key:
    textColor: "{colors.ink-muted}"
    typography: "{typography.pillar-focus}"
---

## Overview

**Creative North Star: "The Signal Report"**

Macro Longevity is a personal, evidence-based reference manual for an adult in Singapore. The landing page is a compact signal report: an editorial serif headline, a short evidence ribbon, and a two-column readout of the daily habits, inputs, and markers that shape healthspan. It should feel like the front page of a clinical annual report — calm, sourced, and legible at a glance — not a dashboard or a marketing site.

Phase 1 is the landing page and its minimal PWA foundation. Future phases add one pillar reference at a time using the Reference-first pattern: five-second lookup tables above the fold, with deeper explanation in native `<details>` expanders. The design system must make that expansion feel like turning pages in the same report, not adding widgets to a product.

**Key Characteristics:**
- Hairline rules plus flat tonal mini-visuals instead of cards, tiles or bento grids.
- Warm paper light surfaces and dimmed slate dark surfaces, with no pure black or pure white.
- Newsreader sets the headline, pillar titles and values; Public Sans carries body copy, labels and data annotations; labels never drop below 0.75rem and focus copy never below 0.875rem.
- Data-poster hierarchy: sourced anchor figures, a short focus line, and one schematic visual per pillar with no redundant keyword column.
- Static, dependency-free delivery: semantic HTML, shared CSS, one tiny classic script, local fonts, and a scoped service worker.

**The Hairline + Tonal Rule.** Structure comes from typography, whitespace, 1px rules, and flat tonal bands inside mini-visuals; no cards, boxes, shadows, glass, or decorative gradients.

**The Semantic Tone Rule.** Evergreen marks daily rhythm and focus, ochre marks inputs and ranges, oxide marks upper bounds and avoidants, and indigo marks the scoreboard; every tone is paired with a text label or shape so colour is never the only signal.

**The Lookup Density Rule.** At 1280×720, all three horizon headers and all seven pillar rows fit without scrolling; density comes from rhythm, not from type below the 12px label floor or 14px focus floor.

**The No Dead Link Rule.** Pillar rows stay non-interactive until their pillar page exists; no placeholder routes or dead anchors. External links are limited to source citations and icon credit in the footer.

**The Token Parity Rule.** `DESIGN.md` frontmatter is normative. `styles/tokens.css` mirrors it and `.impeccable/design.json` extends it without duplicating primitives; `node scripts/check.mjs` gates drift.

## Colors

The palette pairs warm uncoated paper with a dimmed blue-green slate. Three semantic accents extend the evergreen signal so each horizon reads as a distinct band of the report without turning the page into a rainbow.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `paper` / `night` | `#F4F0E8` | `#141A1D` | Page canvas; never `#FFFFFF` or `#000000` |
| `paper-deep` / `night-raised` | `#ECE7DD` | `#1B2327` | Quiet control hover surface |
| `ink` / `night-ink` | `#1E2523` | `#EAE6DD` | Primary text |
| `ink-muted` / `night-muted` | `#5A625E` | `#A6AEA9` | Secondary text and labels |
| `hairline` / `night-hairline` | `#D7D0C4` | `#2C373C` | Rules, tracks and hairlines |
| `signal` / `night-signal` | `#1D5C4F` | `#86C9B7` | Focus ring, daily rhythm, sleep and movement visuals |
| `signal-wash` / `night-selection` | `#C9DDD4` | `#2A4441` | Selection wash and soft sleep band |
| `ochre` / `night-ochre` | `#7D5216` | `#D7AD6E` | Inputs, fibre and safe-range bounds |
| `ochre-wash` / `night-ochre-wash` | `#E8DCC4` | `#332919` | Soft safe-range band |
| `oxide` / `night-oxide` | `#8B3529` | `#E29285` | Stop markers, upper limits and avoidants |
| `oxide-wash` / `night-oxide-wash` | `#EBD4CE` | `#3B221E` | Reserved warm wash; never used for muted text |
| `indigo` / `night-indigo` | `#2F4B73` | `#9AB6E0` | Scoreboard, marker bands and optimal reference |
| `indigo-wash` / `night-indigo-wash` | `#D4DDE9` | `#1F2B3D` | Transition band on marker tracks |

Theme is controlled by `color-scheme` and CSS `light-dark()`: no duplicated token blocks. The page follows the OS by default; the header toggle stores an explicit `light` or `dark` override in `localStorage` (`ml-theme`). `meta[name="theme-color"]` is updated from the computed canvas color so browser chrome stays aligned with the tokens.

Colour is never the only signal. Focus rings are accompanied by a visible outline offset, the theme control is an icon with a state-specific accessible label, and every tonal band in the report sits beside a text label or is described in the Reading key. Muted text is never set on a wash surface; text on soft washes uses ink or the matching tone.

## Typography

Newsreader (roman and italic variable) is the editorial voice: page headline, pillar titles, stat values and numeric row values. Public Sans (variable) carries the wordmark-adjacent body copy, lede, focus sentences, labels, units and footer metadata. Both families are OFL-licensed, self-hosted Latin subsets in `assets/fonts/` and preloaded; no third-party font origins are allowed.

Scale steps at `48rem`. Hard floors: every label, unit and footer line is at least `0.75rem` (12px); focus copy is at least `0.875rem` (14px). There is no fluid `clamp()` inside token values so the frontmatter stays machine-checkable, and no type below 12px anywhere in `app.css`.

| Token | Family | Mobile | From `48rem` | Use |
| --- | --- | --- | --- | --- |
| `wordmark` | Newsreader 600 | 1.125rem / 1.15, -0.015em | 1.3125rem / 1.1 | Header identity |
| `display` | Newsreader 500 | 2.25rem / 1.04, -0.024em | 3.375rem / 1, -0.028em | Page `h1` |
| `lede` | Public Sans 400 | 0.875rem / 1.45 | 0.9375rem / 1.45 | Intro sentence |
| `stat-value` | Newsreader 500 | 1.5rem / 1.1, -0.02em | 2.25rem / 0.95, -0.022em | Ribbon anchor numbers |
| `stat-label` | Public Sans 600 | 0.75rem / 1.25, +0.06em | same | Ribbon labels, value labels, units, captions |
| `pillar-title` | Newsreader 600 | 1.0625rem / 1.18 | 1.1875rem / 1.15 | Row `h3` |
| `pillar-value` | Newsreader 500 | 1.375rem / 1.05 | 1.625rem / 1.05 | Numeric row values |
| `pillar-value-small` | Newsreader 500 | 1.125rem / 1.15 | 1.25rem / 1.15 | Conceptual values such as `RDA → UL` |
| `pillar-focus` | Public Sans 400 | 0.875rem / 1.38 | 0.9375rem / 1.38 | Row focus sentence and Reading key copy |
| `horizon-label` | Public Sans 600 | 0.75rem / 1.2, +0.08em | same | Eyebrow, horizon `h2`, group numbers, key title |
| `index` | Public Sans 600 | 0.75rem / 1.2, +0.04em | same | Pillar index `01`–`07` |
| `meta` | Public Sans 400 | 0.75rem / 1.35, +0.01em | same | Footer, notes and skip link |

Newsreader italic is reserved for the emphasised word in the headline and the three short horizon glosses. Public Sans uppercase labels carry letter-spacing; prose never uses all-caps or synthesized italics. All numerals in the ribbon, rows and marker labels use lining tabular figures.

## Layout

The content column is `min(calc(100% - 2 × gutter), 75rem)` with a gutter that scales from 16px to 40px. The header, landing report and footer share that column and their hairlines align. The header is a single 48px row: wordmark left, a 44×44 icon-only theme button right, no navigation until destination pages exist.

The page has four layers:

1. **Hero** — eyebrow, Newsreader `h1`, and short lede on the left; an evidence ribbon on the right with three anchors: `7–8 h` sleep reference, `5–7k` daily steps, and `6` core markers.
2. **Daily Rhythm** (`01`) — Sleep, Movement, Hydration & Electrolytes.
3. **Inputs & Guardrails** (`02`) — Gut & Core Foods, Supplementation, Critical Avoidants.
4. **Scoreboard** (`03`) — Health Biomarkers panel, followed by the Reading key aside.

Each pillar row has four parts: zero-padded index, title, focus sentence, and a right-aligned value block with a figure, a short label and a flat mini-visual. The keyword/tag column is gone. The Health Biomarkers pillar is a full-width schematic panel of six markers in Singapore units (`BP mmHg`, `HbA1c %`, `hs-CRP mg/L`, `ApoB g/L`, `LDL mmol/L`, `HDL mmol/L`) with flat optimal/transition bands and no numeric thresholds.

Layout breakpoints:

- **Below `48rem`:** single column. Hero stacked; stat ribbon three equal columns; each row puts index, title and right-aligned value on top, with the focus sentence wrapping beneath title; mini-visuals stay inside the value column. The marker grid stays two columns. Nothing essential is hidden.
- **`48rem` to `77.99rem`:** single column sections. Rows use a three-column grid (index | title+focus | value); the hero stays stacked with the ribbon full width.
- **At `78rem` and above:** the report grid becomes two columns with CSS Grid placement — `01 Daily Rhythm` top-left, `02 Inputs & Guardrails` top-right, `03 Scoreboard` bottom-left, and the Reading key bottom-right. DOM order remains `01 → 02 → 03 → aside` for assistive tech and source order. At 1280×720 all three horizon headers and all seven pillar articles fit without scrolling.
- **Scaling:** an eighth or ninth pillar adds a row to an existing horizon; columns do not change and copy never hardcodes the pillar count.

All standalone controls (wordmark, skip link, theme toggle) are at least 44×44px. Inline source and credit links in footer prose are the only target-size exception. The skip link jumps to `#pillars`; DOM order is header, main, footer. No horizontal scroll decks, sticky bars or overlays exist in Phase 1.

## Elevation & Depth

There is no elevation. Surfaces are flat; hierarchy comes from type scale, measure, whitespace, 1px rules and flat tonal bands. The only tonal shift is the quiet hover/active surface on the theme button. Shadows, glows, glassmorphism and translucent chrome are not part of the system.

## Shapes

Corners are near-square: `2px` for the theme toggle and focus outline. Pills and rounded cards are absent. The only round forms are the tiny nutrient-node markers inside the Hydration mini-visual (`--radius-round`), and the mini-visual rails themselves never become cards. Flat rectangular segments define every chart-like mark.

## Components

- **Site header:** 48px quiet bar with a 44px wordmark link and a 44×44 icon-only theme button. The button is `hidden` in HTML and revealed by script so it never appears as a dead control without JavaScript.
- **Theme toggle:** inline SVG moon in light theme and sun in dark theme from thesvg UI outline icons (GLINR Studios, CC BY 4.0), `currentColor` stroke; hover raises the paper/slate surface, active uses the hairline tone, focus uses the signal outline. `aria-label` states the action (“Switch to dark theme” / “Switch to light theme”).
- **Stat ribbon:** a semantic `<dl>` with three bordered cells. Values are Newsreader, labels are Public Sans uppercase with numbered source markers (`¹ ²`) matching the footer source list. The first value uses signal; the third uses indigo to tie to the Scoreboard.
- **Horizon header:** grid/flex row with tone-coloured index, uppercase `h2`, hairline rule and an italic Newsreader gloss. It groups pillars semantically and carries no background or border box.
- **Pillar row:** `article` with zero-padded index, Newsreader title, secondary-ink focus sentence, and a right value block (Newsreader figure, Public Sans label, flat mini-visual). Values use the semantic tone only where it carries meaning (`RDA → UL` in ochre, avoidant count in oxide). Rows are not focusable in Phase 1.
- **Mini-visuals:** sleep band, step ticks, Na/K/Mg node rail, four staple bars, safe-range rail, five oxide crosses, each with `role="img"` and an accessible label. They are schematic and flat; no gradients or data-less decoration.
- **Health Biomarkers panel:** one border-top/bottom hairline panel with a six-item grid. Each marker has its name and unit on one line and a three-segment flat track (solid indigo, indigo-wash, hairline) below. The caption reads “schematic bands · not to scale”; no universal numeric thresholds are printed.
- **Reading key:** an `<aside>` with a styled `<p>` title (not a heading, so the document keeps exactly three `h2`s and seven `h3`s), three swatch explanations (Target, Range, Stop) covering the indigo optimal marker bands, the ochre/oxide safe-range rail, the evergreen-capped sleep reference and the muted gray higher-risk marker segment, plus the ACE vs AHA/ACC risk-stratification and not-to-scale note.
- **Footer:** disclaimer, Singapore units (`mmHg · mmol/L · g/L · % · mg/L`), numbered source citations, and the thesvg/GLINR Studios CC BY 4.0 icon credit. Source and credit links are the only external URLs anywhere in the page.

The `.impeccable/design.json` sidecar carries component previews with `ds-` classes and theme-aware CSS variables; it extends this document rather than replacing it.

## Do's and Don'ts

- Do keep every concept in one pillar and cross-link later rather than repeating it.
- Do preserve Singapore report units: mmHg, mmol/L, g/L, %, mg/L.
- Do keep the 44px minimum touch target, visible focus ring, and reduced-motion fallback.
- Do pair every chart tone with a label or shape, and label schematic bands as not to scale.
- Do add a pillar by adding a row and a pillar page, not by redrawing the grid.
- Do bump the service-worker `VERSION` whenever a precached asset changes.
- Don't introduce cards, bento grids, fake KPI tiles, or decorative gradients.
- Don't use pure #000000 or #FFFFFF, glassmorphism, or drop shadows.
- Don't load fonts, scripts, or styles from third-party origins.
- Don't hardcode the pillar count in headings or metadata.
- Don't treat culinary seed oils as equivalent to smoking or alcohol.
- Don't present risk-stratified biomarker thresholds as universal targets, or treat long sleep as a goal.
- Don't put external URLs anywhere except source citations and icon credit in the footer.
