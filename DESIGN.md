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
  night: "#141A1D"
  night-raised: "#1B2327"
  night-ink: "#EAE6DD"
  night-muted: "#A6AEA9"
  night-hairline: "#2C373C"
  night-signal: "#86C9B7"
  night-selection: "#2A4441"
typography:
  wordmark:
    fontFamily: '"Archivo", system-ui, sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  display:
    fontFamily: '"Archivo", system-ui, sans-serif'
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  lede:
    fontFamily: '"Archivo", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  pillar-title:
    fontFamily: '"Archivo", system-ui, sans-serif'
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  pillar-focus:
    fontFamily: '"Archivo", system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  horizon-label:
    fontFamily: '"IBM Plex Mono", ui-monospace, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.08em"
  index:
    fontFamily: '"IBM Plex Mono", ui-monospace, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.04em"
  tag:
    fontFamily: '"IBM Plex Mono", ui-monospace, monospace'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "0.01em"
  meta:
    fontFamily: '"IBM Plex Mono", ui-monospace, monospace'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.02em"
  control:
    fontFamily: '"IBM Plex Mono", ui-monospace, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.06em"
  md:
    display:
      fontFamily: '"Archivo", system-ui, sans-serif'
      fontSize: "3.25rem"
      fontWeight: 600
      lineHeight: 1.05
      letterSpacing: "-0.03em"
    lede:
      fontFamily: '"Archivo", system-ui, sans-serif'
      fontSize: "1.125rem"
      fontWeight: 400
      lineHeight: 1.5
      letterSpacing: "0em"
    pillar-title:
      fontFamily: '"Archivo", system-ui, sans-serif'
      fontSize: "1.1875rem"
      fontWeight: 600
      lineHeight: 1.25
      letterSpacing: "-0.01em"
    pillar-focus:
      fontFamily: '"Archivo", system-ui, sans-serif'
      fontSize: "0.9375rem"
      fontWeight: 400
      lineHeight: 1.45
      letterSpacing: "0em"
rounded:
  xs: "2px"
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
    typography: "{typography.control}"
    rounded: "{rounded.xs}"
    padding: "0 12px"
    height: "44px"
  theme-toggle-hover:
    backgroundColor: "{colors.paper-deep}"
  theme-toggle-active:
    backgroundColor: "{colors.hairline}"
  wordmark:
    textColor: "{colors.ink}"
    typography: "{typography.wordmark}"
    height: "44px"
  pillar-row:
    textColor: "{colors.ink}"
    typography: "{typography.pillar-title}"
    padding: "10px 0"
  keyword:
    textColor: "{colors.ink-muted}"
    typography: "{typography.tag}"
---

## Overview

**Creative North Star: "The quiet field manual"**

Macro Longevity is a personal, evidence-based reference manual for an adult in Singapore. It is read at a glance between daily actions, so the landing page behaves like the contents ledger of a field manual: calm, finite, typographically ordered, and free of dashboard theatre.

Phase 1 is the landing page and its minimal PWA foundation. Future phases add one pillar reference at a time using the Reference-first pattern: five-second lookup tables above the fold, with deeper explanation in native `<details>` expanders. The design system must make that expansion feel like turning pages in the same book, not adding widgets to a product.

**Key Characteristics:**
- Hairline-ledger rows instead of cards, tiles or bento grids.
- Warm paper light surfaces and dimmed slate dark surfaces, with no pure black or pure white.
- Archivo speaks and IBM Plex Mono labels; body and focus copy never drop below 0.875rem, and labels never below 0.75rem.
- Reference-first hierarchy: title, one-line focus, and a few scan keywords per pillar.
- Static, dependency-free delivery: semantic HTML, shared CSS, one tiny classic script, local fonts, and a scoped service worker.

**The Hairline Rule.** Structure comes from typography, whitespace, and 1px rules; no cards, boxes, shadows, or decorative gradients.

**The One Accent Rule.** Evergreen signal is reserved for focus rings, selection, and the small theme state; text hierarchy comes from ink and muted ink.

**The Lookup Density Rule.** At 1280×720, all three horizon headers and all seven pillar rows fit without scrolling; density comes from rhythm, not from type below the 12px floor.

**The No Dead Link Rule.** Pillar rows stay non-interactive until their pillar page exists; no placeholder routes and no dead anchors.

**The Token Parity Rule.** `DESIGN.md` frontmatter is normative. `styles/tokens.css` mirrors it and `.impeccable/design.json` extends it without duplicating primitives; `node scripts/check.mjs` gates drift.

## Colors

The palette pairs warm uncoated paper with a dimmed blue-green slate. The single evergreen accent reads as signal, not decoration; secondary text stays readable on both the canvas and the raised control surface.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `paper` / `night` | `#F4F0E8` | `#141A1D` | Page canvas; never `#FFFFFF` or `#000000` |
| `paper-deep` / `night-raised` | `#ECE7DD` | `#1B2327` | Quiet control hover surface |
| `ink` / `night-ink` | `#1E2523` | `#EAE6DD` | Primary text: 13.75:1 light, 14.11:1 dark on canvas |
| `ink-muted` / `night-muted` | `#5A625E` | `#A6AEA9` | Secondary text: 5.53:1 light, 7.74:1 dark on canvas; 5.10:1 / 7.03:1 on raised surfaces |
| `hairline` / `night-hairline` | `#D7D0C4` | `#2C373C` | Row, horizon and header rules |
| `signal` / `night-signal` | `#1D5C4F` | `#86C9B7` | Focus ring and accent: 6.85:1 light, 9.25:1 dark on canvas |
| `signal-wash` / `night-selection` | `#C9DDD4` | `#2A4441` | Text selection wash with ink text |

Theme is controlled by `color-scheme` and CSS `light-dark()`: no duplicated token blocks. The page follows the OS by default; the header toggle stores an explicit `light` or `dark` override in `localStorage` (`ml-theme`). `meta[name="theme-color"]` is updated from the computed canvas color so browser chrome stays aligned with the tokens.

Color is never the only signal. Focus rings are accompanied by a visible outline offset, and the theme control always states the current theme in words.

## Typography

Archivo is the editorial grotesque for the headline, row titles, lede and focus lines. IBM Plex Mono labels horizons, indices, keywords, footer metadata and the theme control. Both families are OFL-licensed, self-hosted Latin subsets in `assets/fonts/` and preloaded; no third-party font origins are allowed.

Scale is a minor-third rhythm with a hard floor: labels and keywords sit at `0.75rem` (12px), focus copy at `0.875rem` on mobile and `0.9375rem` from `48rem` upward. Display sizes step at `48rem`; no fluid `clamp()` is used inside token values so the frontmatter stays machine-checkable.

| Token | Family | Mobile | From `48rem` | Use |
| --- | --- | --- | --- | --- |
| `wordmark` | Archivo 600 | 0.9375rem / 1.2 | same | Header identity |
| `display` | Archivo 600 | 2.25rem / 1.05, -0.03em | 3.25rem / 1.05 | Page `h1` |
| `lede` | Archivo 400 | 1rem / 1.5 | 1.125rem / 1.5 | Intro sentence |
| `pillar-title` | Archivo 600 | 1.125rem / 1.25 | 1.1875rem / 1.25 | Row `h3` |
| `pillar-focus` | Archivo 400 | 0.875rem / 1.45 | 0.9375rem / 1.45 | One-line row focus |
| `horizon-label` | Plex Mono 500 | 0.75rem / 1.2, +0.08em | same | Horizon `h2`, uppercase eyebrow |
| `index` | Plex Mono 500 | 0.75rem / 1.2, +0.04em | same | Pillar index `01`–`07` |
| `tag` | Plex Mono 400 | 0.75rem / 1.3, +0.01em | same | Keyword list items |
| `meta` | Plex Mono 400 | 0.75rem / 1.4, +0.02em | same | Footer and skip link |
| `control` | Plex Mono 500 | 0.75rem / 1, +0.06em | same | Theme toggle |

Monospace is a label voice, not a paragraph voice. Indices and footer numerals use tabular lining figures. Uppercase is reserved for short mono labels; prose never uses all-caps or synthesized italics.

## Layout

The content column is `min(calc(100% - 2 × gutter), 74rem)` with a gutter that scales from 16px to 40px. The header, main ledger and footer share that column and their hairlines align. The header is a single 3.5rem row: wordmark left, theme toggle right, no navigation until destination pages exist.

The landing page has three layers: a compact intro (eyebrow, `h1`, lede), three horizon sections (`h2` plus hairline), and seven pillar rows (`article` with index, title, focus, keywords). Horizons are lightweight labels, never boxes. A row is separated only by its bottom hairline.

Row breakpoints:

- **Below `48rem`:** two-column grid (index + title), then focus and wrapped keywords beneath. Rows grow vertically; nothing is hidden.
- **`48rem` to `78rem`:** three-column top line (index, title, keywords right-aligned), focus on a second line spanning the text columns.
- **At `78rem` and above:** a four-column single-line ledger — index, fixed-rhythm title column, flexible focus column, and a 17rem keyword column. At 1280×720 the desktop ledger row is 48px high, so the three horizon labels and seven rows all sit above the fold.
- **Scaling:** an eighth or ninth pillar adds a row to an existing horizon or a fourth horizon section; columns do not change. Headings and metadata never state a hardcoded pillar count.

Keywords are plain text separated by spacing below `78rem` and by an interpunct at `78rem` and above. They do not become pills. Rows are not focusable in Phase 1 because they do not yet navigate anywhere.

All interactive targets are at least 44×44px. The skip link jumps to `#pillars`; the DOM order is header, main, footer. No horizontal scroll decks, sticky bars or overlays exist in Phase 1.

## Elevation & Depth

There is no elevation. Surfaces are flat; hierarchy comes from type scale, measure, whitespace and 1px rules. The only tonal shift is the quiet hover/active surface on the theme toggle. Shadows, glows, glassmorphism and translucent chrome are not part of the system.

## Shapes

Corners are near-square: `2px` for the theme toggle and focus outline. Pills and rounded cards are absent. The only circular/separator glyph is the interpunct between desktop keywords, which comes from the text face and is never an icon.

## Components

- **Site header:** 56px quiet bar with a 44px wordmark link and a 44px text theme control. The control is `hidden` in HTML and revealed by script so it never appears as a dead button without JavaScript.
- **Theme toggle:** mono uppercase label `Theme: Light` / `Theme: Dark`; hover raises the paper/slate surface, active uses the hairline tone, focus uses the signal outline. `aria-label` states the current theme and the action.
- **Horizon header:** mono uppercase `h2` with a bottom hairline. It groups pillars semantically and carries no background or border box.
- **Pillar row:** `article` with zero-padded mono index, Archivo title, secondary-ink focus sentence, and a keyword list. The desktop row is 48px and the mobile row keeps index and title on one baseline.
- **Keyword list:** semantic `<ul>` with an accessible label for the pillar's focus areas. Separators appear only in the single-line desktop layout.
- **Footer:** two mono metadata lines: scope note and Singapore units. It wraps without changing the ledger width.

The `.impeccable/design.json` sidecar carries component previews with `ds-` classes and theme-aware CSS variables; it extends this document rather than replacing it.

## Do's and Don'ts

- Do keep every concept in one pillar and cross-link later rather than repeating it.
- Do preserve Singapore report units: mmHg, mmol/L, %, mg/L.
- Do keep the 44px minimum touch target, visible focus ring, and reduced-motion fallback.
- Do add a pillar by adding a row and a pillar page, not by redrawing the grid.
- Do bump the service-worker `VERSION` whenever a precached asset changes.
- Don't introduce cards, bento grids, fake KPI tiles, or stat strips on the landing page.
- Don't use pure #000000 or #FFFFFF, glassmorphism, or decorative gradients.
- Don't load fonts, scripts, or styles from third-party origins.
- Don't hardcode the pillar count in headings or metadata.
- Don't treat culinary seed oils as equivalent to smoking or alcohol.
