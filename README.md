# Macro Longevity

A calm, dependency-free Singapore reference for the daily habits and health markers that shape healthspan. Phase 1 ships only the landing page — the two-column "Signal Report" data poster — and its minimal PWA and token foundation.

## Run

```sh
make run
```

Open `http://127.0.0.1:8081/`. Override with `make run PORT=8080`; `make serve` is an alias. Service-worker installation requires `localhost` or HTTPS. Without `make`: `python3 -m http.server 8081 --bind 127.0.0.1`.

## Check

```sh
node scripts/check.mjs
```

The zero-dependency gate verifies:

- token parity across `DESIGN.md`, `.impeccable/design.json` and `styles/tokens.css`
- WCAG AA contrast for every text/surface and semantic-tone pair, plus 12px/14px type floors
- single `main`/`h1`, three horizon `h2`s, seven pillar `article`/`h3`s, and DOM order 01 → 02 → 03 → Reading key
- relative local URLs and targets, with external `https://` citations and icon credit allowed only in the footer
- icon-only theme control, sourced evidence copy, six-marker schematic panel and footer citations
- manifest fields, icon dimensions and PNG files
- the exact service-worker precache list (`phase1-v2`) and its files
- breakpoint, reduced-motion, 44px target, focus-ring and tone-usage rules in CSS

## Structure

```text
Makefile                make run / make serve (default 8081)
index.html              Landing page (Phase 1 only)
manifest.json           Minimal install manifest
sw.js                   Versioned Phase 1 shell precache (phase1-v2)
styles/tokens.css       CSS custom properties + @font-face
styles/app.css          Layout and components only; no raw colors
js/app.js               Theme init/toggle + service-worker registration
assets/fonts/           Self-hosted Newsreader + Public Sans + OFL texts
assets/icons/           Generated monogram PWA icons
scripts/check.mjs       Zero-dependency static gate
DESIGN.md               Normative design tokens (YAML frontmatter) + rules
.impeccable/design.json Impeccable schemaVersion 2 sidecar (metadata only)
```

There is no build step and no runtime or committed npm dependency. Future pillar pages live in sibling directories such as `sleep/index.html` and link back with relative URLs.

## Design tokens

`DESIGN.md` frontmatter is the normative token layer in Impeccable/Stitch format. `.impeccable/design.json` is the schemaVersion 2 sidecar for color metadata, motion, breakpoints, component previews and narrative. `styles/tokens.css` mirrors the tokens as CSS custom properties; colors use `light-dark()` so both themes share one declaration.

The type pairing is Newsreader (roman + italic variable) for display, pillar titles and values, and Public Sans for body, labels, units and metadata. Four semantic tones carry the report: evergreen for daily rhythm and focus, ochre for inputs and ranges, oxide for stop markers and avoidants, and indigo for the scoreboard. Each tone is paired with a label or shape; schematic bands are labelled not to scale.

The landing page's three evidence anchors are sourced from a 2025 GeroScience sleep meta-analysis (79 cohorts), the 2026 ACC Scientific Statement on exercise, and the WHO 2023 carbohydrate guideline. Biomarker thresholds stay off the landing page until the biomarker pillar can show the risk-stratified Singapore and international positions. External links are limited to those cited sources and the thesvg UI icon credit in the footer.

When a token changes, update all three design files and run `node scripts/check.mjs`. The sidecar was written to the published schema by hand because the Impeccable CLI is not installed in this workspace; refresh it with `impeccable document` when that tool is available.

## Theme and PWA

- The page follows `prefers-color-scheme` until the reader uses the header toggle. An explicit choice is stored in `localStorage` under `ml-theme`.
- The header control is a 44×44 icon-only button: moon in light theme, sun in dark theme (thesvg UI outline icons by GLINR Studios, CC BY 4.0). CSS swaps the icon, and `js/app.js` updates `aria-label` to “Switch to dark theme” or “Switch to light theme”.
- `js/app.js` is loaded in `<head>` so an explicit theme applies before first paint, and `meta[name="theme-color"]` is read from the computed canvas token.
- `sw.js` precaches only the Phase 1 files, serves navigations network-first with the cached index as fallback, and serves precached assets cache-first.
- **Bump `VERSION` in `sw.js` whenever any precached file changes.** `scripts/check.mjs` fails if the precache list drifts from the files that exist.
