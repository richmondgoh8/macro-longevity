# Macro Longevity

A calm, dependency-free Singapore reference for the daily habits and health markers that shape healthspan. Phase 1 ships the landing page — the "Scorecard Bento": six tinted scorecards in two trios above a full-width indigo Health Biomarkers panel — plus its minimal PWA and token foundation. Every page carries one persistent full-width 48px sticky header with the wordmark, the unified Sleep, Movement and Hydration navigation and the theme toggle: on desktop the navigation sits inline in the header, and below `64rem` it becomes a fixed app-style bottom bar. Phase 2 adds the Sleep pillar as a full-width single-page editorial dossier with three always-visible, unnumbered full-height chapters (Night arc, The room, Helpers), a merged dark night-arc act, a sleep-duration bar chart with caveat, a split-view supplement reference and a locally vendored D3 subset. Phase 3 adds the Movement pillar as a reference-first page: a four-cell lookup panel above the fold (Steps, Aerobic, Strength, Effort), four collapsed native `<details>` expanders, a visible safety check and a four-citation footer, sharing the token-only shell with no page-specific JavaScript or charts. Phase 4 adds the Hydration & Electrolytes pillar in the same reference-first pattern: a four-cell lookup panel (Fluids, Sodium, Sweat days, Sick days), four collapsed native `<details>` expanders, a visible safety check and a five-citation footer. Phase 5 adds the Foods pillar in the same reference-first pattern: a four-cell lookup panel (Fibre, Produce, Protein, Fermented), four collapsed native `<details>` expanders, a visible safety check and a six-citation footer. Phase 6 adds the Supplements pillar in the same pattern: a four-cell lookup panel (Omega-3, Creatine, Vitamin D + K2, Magnesium glycinate), four collapsed native `<details>` expanders, a visible safety check and a seven-citation footer (eight links), with the shared three-item navigation; Foods and Supplements sit outside that Daily Rhythm navigation and mark no item current. Phase 7 adds the Avoidants pillar in the same pattern: a four-cell lookup panel (Tobacco, Alcohol, Ultra-processed, Fats & oils), four collapsed native `<details>` expanders, a visible safety check and an eleven-citation footer (eleven links), with all six landing cards live; Foods, Supplements and Avoidants sit outside that Daily Rhythm navigation and mark no item current.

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

- token parity across `DESIGN.md`, `.impeccable/design.json` and `styles/tokens.css`, including base, `48rem` and bento tier typography and all 34 color primitives
- WCAG AA contrast for every text/surface, card-tint and marker-chip pair, plus 12px label and 14px focus type floors
- single `main`/`h1`, three group `h2`s, six scorecard `h3`s and seven pillar `article`s on the landing page, plus six scorecards, six biomarker marker cards, all six scorecards live (Sleep, Movement, Hydration, Foods, Supplements and Avoidants) and the unified header navigation (no current item on landing); the Sleep page keeps one `main`, one `h1`, three always-visible unnumbered full-width chapters, the shared full-width sticky header carrying the unified navigation and theme toggle, a responsive three-item pillar navigation (inline in the header from `64rem`, fixed app-style bottom bar below) and Sleep current; the Movement page keeps one `main`, one `h1`, two `h2`s, four lookup `h3`s, four collapsed native `<details>` expanders, a visible safety check, only `../js/app.js` (no page script, D3 or charts) and the shared three-item navigation with Movement current; the Hydration page keeps the same reference-first structure with four lookup cells, four expanders, a visible safety check and the shared three-item navigation with Hydration current; the Foods page keeps the same reference-first structure with four lookup cells, four expanders, a visible safety check, only `../js/app.js` and the shared three-item navigation with no current item; the Supplements page keeps the same reference-first structure with four lookup cells, four expanders, a visible safety check, only `../js/app.js` and the shared three-item navigation with no current item; and the Avoidants page keeps the same reference-first structure with four lookup cells, four expanders, a visible safety check, only `../js/app.js` and the shared three-item navigation with no current item
- static presence of the `@media (max-width: 27rem)`, `24rem` and `21.5rem` narrow-header rules, the `48rem`, `78rem` and `90rem × 66rem` breakpoint rules, and the shared `styles/app.css` sticky-header and responsive navigation shell (runtime reflow is checked in a browser)
- relative local URLs and targets, with external `https://` source citations allowed only inside the collapsed footer disclosure
- moon/sun icon + Dark/Light theme control on every page, sourced reference copy, and the collapsed “Sources & notes” disclosure holding the disclaimer, units and single-column citations
- Sleep page full-width dossier layout and merged Night arc act (shared sticky header with unified navigation and theme toggle, responsive three-item pillar navigation inline in the header on desktop and fixed app-style bottom bar on mobile, unnumbered chapters, stations, live example-window caption, morphing arc band and 0% baseline sleep-duration bar chart with caveat), numbered hotspots with directional room popup, clinical-first Helpers order (Rule out first, CBT-I, Levers & supplements), 12-row split-view supplement reference with sticky wide pane and inline phone pane (no trial bars, one selection, accessible close), progressive reveals, prefers-reduced-motion handling, fixed Top shortcut lifted above the mobile bottom bar after one viewport at every width, footer clearance for the bottom bar, 17 footer citations with caveats, 44px targets, token-only styles and reduced-motion coverage
- Movement page token-only Reference-first layout (tinted signal lookup panel with four canvas cells, numbered study-sized evidence copy in four collapsed expanders, visible oxide-kicker safety card, four collapsed footer citations carrying five source links with ACC-only attribution and observational caveats), shared three-item navigation with Sleep non-current and Movement current, footer docking, 44px targets, visible focus, reduced-motion coverage and glyph coverage
- Hydration page token-only Reference-first layout (tinted signal lookup panel with four canvas cells, study-sized evidence copy in four collapsed expanders, visible oxide-kicker safety card, five collapsed footer citations carrying six source links with EFSA/WHO/HealthHub attribution and sodium/salt caveats), shared three-item navigation with Hydration current, footer docking, 44px targets, visible focus, reduced-motion coverage and glyph coverage
- Foods page token-only Reference-first layout (tinted signal lookup panel with four canvas cells, study-sized evidence copy in four collapsed expanders, visible oxide-kicker safety card, six collapsed footer citations carrying six source links with WHO/HealthHub/ESPEN attribution, psyllium lipid-marker limits and observational fermented-food caveats), shared three-item navigation with no current item, footer docking, 44px targets, visible focus, reduced-motion coverage and glyph coverage
- Supplements page token-only Reference-first layout (tinted signal lookup panel with four canvas cells, study-sized evidence copy in four collapsed expanders, visible oxide-kicker safety card, seven collapsed footer citations carrying eight source links with Cochrane/ISSN/Endocrine Society attributions, magnesium low-certainty caveats, observational multivitamin caveats and NMN/taurine outcome caveats), shared three-item navigation with no current item, footer docking, 44px targets, visible focus, reduced-motion coverage and glyph coverage
- Avoidants page token-only Reference-first layout (tinted oxide lookup panel with four canvas cells, study-sized evidence copy in four collapsed expanders, visible oxide-kicker safety card, eleven collapsed footer citations carrying eleven source links with WHO/HealthHub/MOH attributions, observational UPF caveats, short-term feeding-trial limits and thin reheated-oil outcome evidence), shared three-item navigation with no current item, footer docking, 44px targets, visible focus, reduced-motion coverage and glyph coverage
- the local D3 v7.9 subset banner and ISC licence beside it, loaded before `js/sleep.js` only on Sleep
- WOFF2 glyph coverage for every character rendered in `index.html`, `sleep/index.html`, `movement/index.html`, `hydration/index.html`, `foods/index.html`, `supplements/index.html`, `avoidants/index.html` and `js/sleep.js`, rejecting unsupported symbols
- manifest fields, icon dimensions and PNG files
- the exact service-worker precache list (`phase7-v1`), 28 files, `/sleep`, `/movement`, `/hydration`, `/foods`, `/supplements` and `/avoidants` redirects and the Sleep, Movement, Hydration, Foods, Supplements and Avoidants navigation fallbacks
- breakpoint, reduced-motion, 44px target, focus-ring, disclosure and card-tone rules in CSS

## Structure

```text
Makefile                make run / make serve (default 8081)
index.html              Landing page (Phase 1) with unified pillar navigation and live cards
sleep/index.html        Sleep pillar page (Phase 2)
movement/index.html     Movement pillar page (Phase 3)
hydration/index.html    Hydration & Electrolytes pillar page (Phase 4)
foods/index.html        Foods pillar page (Phase 5)
supplements/index.html  Supplements pillar page (Phase 6)
avoidants/index.html    Avoidants pillar page (Phase 7)
manifest.json           Minimal install manifest
sw.js                   Versioned Phase 7 shell precache (phase7-v1) + Sleep/Movement/Hydration/Foods/Supplements/Avoidants fallbacks
styles/tokens.css       CSS custom properties + @font-face
styles/app.css          Landing layout, sticky header, unified responsive pillar navigation, theme control and narrow-header rules; no raw colors
styles/pillar.css       Shared pillar content shell, footer clearance and footer disclosure; no raw colors
styles/sleep.css        Sleep pillar layout and illustrations; no raw colors
styles/movement.css     Movement pillar lookup, expanders and safety card; no raw colors
styles/hydration.css    Hydration pillar lookup, expanders and safety card; no raw colors
styles/foods.css        Foods pillar lookup, expanders and safety card; no raw colors
styles/supplements.css  Supplements pillar lookup, expanders and safety card; no raw colors
styles/avoidants.css    Avoidants pillar lookup, expanders and safety card; no raw colors
js/app.js               Theme init/toggle + root service-worker registration
js/sleep.js             Sleep dossier visuals & interactions: reveal staging, reduced-motion handling, night arc stations, duration bar chart, directional room popups, split-view supplement reference, micro-interactions and back-to-top
js/vendor/              Local tree-shaken D3 v7.9 subset + ISC licence
assets/fonts/           Self-hosted Newsreader + Public Sans + OFL texts
assets/icons/           Generated monogram PWA icons
scripts/check.mjs       Zero-dependency static gate
DESIGN.md               Normative design tokens (YAML frontmatter) + rules
.impeccable/design.json Impeccable schemaVersion 2 sidecar (metadata only)
```

There is no build step and no runtime or committed npm dependency. Pillar pages live in sibling directories such as `sleep/index.html`, `movement/index.html`, `hydration/index.html`, `foods/index.html`, `supplements/index.html` and `avoidants/index.html` and link back with relative URLs; landing cards stay inert until their pillar page exists, and all six cards (Sleep, Movement, Hydration, Foods, Supplements and Avoidants) link today. Every page shares the unified three-item Sleep, Movement and Hydration navigation and sticky header from `styles/app.css`; Foods, Supplements and Avoidants sit under Inputs & Guardrails outside that navigation and mark no item current, and `styles/pillar.css` carries the pillar content shell and footer clearance.

## Design tokens

`DESIGN.md` frontmatter is the normative token layer in Impeccable/Stitch format. `.impeccable/design.json` is the schemaVersion 2 sidecar for color metadata, motion, breakpoints, component previews and narrative. `styles/tokens.css` mirrors the tokens as CSS custom properties; colors use `light-dark()` so both themes share one declaration.

The type pairing is Newsreader (roman + italic variable) for display, card titles, values and biomarker targets, and Public Sans for body, labels, units and metadata. Four semantic tones carry the scorecard: evergreen for daily rhythm and focus, ochre for inputs and fibre, oxide for avoidants, and indigo for the biomarker panel. Each tone tints its card surface and is paired with a label or shape; the bundled fonts cover Latin text and punctuation but not comparison or arrow symbols or subscript digits.

The landing page's daily pillars cite a 2025 GeroScience sleep meta-analysis (79 cohorts), the 2026 ACC Scientific Statement on exercise, EFSA 2010 with HealthHub Singapore and WHO sodium for fluids, and the WHO 2023 carbohydrate guideline for fibre. Biomarker cards show common reference targets with units and plain-language purposes, sourced from the 2025 AHA/ACC blood pressure guideline, ADA 2026 Standards of Care, the AHA/CDC hs-CRP statement, and MOH/ACE with the NLA 2024 ApoB consensus; the individual-goals disclaimer lives in the collapsed “Sources & notes” footer disclosure alongside the citations. External links are limited to those cited sources.

The Sleep pillar reuses the same 34 colour primitives and semantic tokens, with no new primitives. Its three chapters cite the GeroScience sleep-duration meta-analysis, the 2026 Singapore bedroom field study, the 2025 Singapore ventilation pilot, ASHRAE, NEA, Caddick, ACP, AASM Sleep Education, CDC Yellow Book, bpac NZ, HealthHub and PubMed entries for caffeine, alcohol, exercise, warm bathing, all 12 supplement and melatonin rows (including Ashwagandha and CBD), plus the US openFDA recall and CNB CBD FAQ. All 17 numbered citations and the US-only/voluntary-reporting caveats live in the collapsed footer disclosure, never on the open page.

The Movement pillar also adds no tokens. Its four numbered citations (five links) cover the 2026 ACC Scientific Statement on exercise (attributed to the ACC alone, not ACC/AHA, with its Guideline Central secondary summary), the 2026 BJSM resistance-training prospective cohort study, the 2025 ACC cardiorespiratory-fitness analysis and the MOH/HPB NPHS 2025 release. Observational findings are framed as associations, the visible safety check stays on the open page, and the citation links, units and caveats live in its collapsed footer disclosure.

The Hydration & Electrolytes pillar also adds no tokens. Its five numbered citations (six links) cover the EFSA 2010 water opinion, HealthHub Singapore dehydration guidance, the WHO sodium reduction fact sheet with HealthHub Eat Less, the 2015 exercise-associated hyponatraemia consensus and WHO/UNICEF reduced-osmolarity oral rehydration salts. Sodium stays an upper limit rather than a target, drinking to thirst and hyponatraemia guidance stay visible, ORS is framed for illness rather than sport, and the citation links, units and caveats live in its collapsed footer disclosure.

The Foods pillar also adds no tokens. Its six numbered citations (six links) cover the WHO 2023 carbohydrate guideline, HealthHub Singapore fibre guidance (reviewed 23 Dec 2026), the 2025 fibre umbrella review, the 2018 psyllium randomised-trial meta-analysis, the ESPEN 2014 protein recommendation and the 2026 fermented-foods cohort meta-analysis. WHO and HealthHub fibre figures, psyllium lipid-marker effects, ESPEN protein targets and observational fermented-food associations stay attributed and sized to their sources; gradual fibre increase and clinician advice for bowel, kidney or medicine concerns stay visible in the safety card, and the citation links, units and caveats live in its collapsed footer disclosure.

The Supplements pillar also adds no tokens. Its seven numbered citations (eight links) cover the Cochrane 2020 omega-3 review, the ISSN 2017 creatine position stand, the Endocrine Society 2024 vitamin D guideline, the 2025 magnesium RCT and 2026 systematic review, the 2024 multivitamin cohort analysis, the 2026 NMN randomised trial and the 2025 taurine cohort analysis. Omega-3 cardiovascular null findings, creatine strength/lean-mass framing, vitamin D dose ceiling and no-routine-testing stance, magnesium low certainty and the multivitamin, NMN and taurine skip verdicts stay attributed and sized to their sources; clinician or pharmacist advice for medicines, kidney disease, pregnancy, surgery and vitamin K2-warfarin interactions stays visible in the safety card, and the citation links, units and caveats live in its collapsed footer disclosure.

The Avoidants pillar also adds no tokens. Its eleven numbered citations (eleven links) cover the WHO 2026 tobacco fact sheet, the WHO 2020 smoking-cessation Q&A, the HealthHub Singapore I Quit Programme, the WHO 2024 alcohol fact sheet, the HealthHub Singapore alcohol guide reviewed 13 March 2026, the 2024 BMJ UPF umbrella review, the 2025 UPF mortality meta-analysis, the 2019 inpatient UPF feeding trial, the WHO 2024 trans fat fact sheet, the MOH Singapore PHO ban and the 2024 reheated-oil narrative review. Tobacco and alcohol no-safe-level findings, UPF observational associations, the short-term feeding trial and thin reheated-oil outcome evidence stay attributed and sized to their sources; QuitLine, clinician or pharmacist support and alcohol abstain groups stay visible in the safety card, and the citation links, units and caveats live in its collapsed footer disclosure.

When a token changes, update all three design files and run `node scripts/check.mjs`. The sidecar was written to the published schema by hand because the Impeccable CLI is not installed in this workspace; refresh it with `impeccable document` when that tool is available.

## Theme and PWA

- The page follows `prefers-color-scheme` until the reader uses the header toggle. An explicit choice is stored in `localStorage` under `ml-theme`.
- The header control is a 44px-minimum button pairing a moon icon in light theme or sun icon in dark theme with the visible “Dark”/“Light” label (below `24rem` on every page it collapses to a 44px icon button with its label hidden and `aria-label` intact). The icons are original inline SVG circle/line/mask primitives in `currentColor` with no third-party attribution. `js/app.js` updates both the `.theme-label` text and `aria-label` (“Switch to dark theme” or “Switch to light theme”) on load, click, system theme change and storage sync.
- `js/app.js` is loaded in `<head>` so an explicit theme applies before first paint, and `meta[name="theme-color"]` is read from the computed canvas token. The same script registers `sw.js` at the site root from any page depth.
- `sw.js` precaches only the 28 Phase 7 files, serves navigations network-first with the matching shell — `sleep/index.html` for Sleep routes, `movement/index.html` for Movement routes, `hydration/index.html` for Hydration routes, `foods/index.html` for Foods routes, `supplements/index.html` for Supplements routes, `avoidants/index.html` for Avoidants routes, otherwise `index.html` — as fallback, redirects `/sleep`, `/movement`, `/hydration`, `/foods`, `/supplements` and `/avoidants` to their trailing-slash routes, and serves precached assets cache-first.
- **Bump `VERSION` in `sw.js` whenever any precached file changes.** `scripts/check.mjs` fails if the precache list drifts from the files that exist.
