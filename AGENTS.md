# AGENTS.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## 5. Project-specific architecture

- Keep Macro Longevity a dependency-free static PWA: semantic HTML, shared CSS, vanilla JS only where needed, local assets, no build step and no committed npm dependencies. Run `make run` (default `127.0.0.1:8081`, override with `PORT=`) for local browser work, and `node scripts/check.mjs` for the static gate.
- Phase 1 is the landing page: the "Scorecard Bento" — a single-column hero above six open, tinted scorecards in two trios (Daily Rhythm and Inputs & Guardrails), with a full-width indigo Health Biomarkers panel of six marker cards docked below. Every page shares one persistent full-width 48px sticky header from `styles/app.css` carrying the wordmark, the unified Sleep, Movement and Hydration navigation (inline icons + labels from `64rem`, a fixed app-style bottom bar below) and the theme toggle; the landing page and Gut & Core Foods mark no navigation item current, while the Sleep, Movement and Hydration pages mark their own with `aria-current="page"`. Below `27rem` the wordmark shrinks to `1rem` and to `0.9rem` with tighter gaps at `21.5rem`, and below `24rem` the theme toggle collapses to a 44px icon button with its label hidden and `aria-label` intact. Cards stay non-interactive until their phase adds real pillar pages; do not add placeholder routes, dead anchors or "coming soon" controls. Only the Sleep, Movement, Hydration & Electrolytes and Gut & Core Foods cards are live today; the other two stay inert.
- Phase 2 is the Sleep pillar at `sleep/index.html`: one continuous editorial dossier with three always-visible, unnumbered chapters (`Night arc`, `The room`, `Helpers`), sharing the unified three-item Sleep + Movement + Hydration navigation from `styles/app.css` inside the persistent full-width 48px sticky header (inline in the header from `64rem`, fixed app-style 56px bottom bar below, current item marked with `aria-current="page"`). Every page and pillar shares that header; there are no chapter links, contents menu, header utilities or manual Pause motion controls. All acts fill the content column edge-to-edge with safe gutters, with no hidden sections, centred reading column, scroll-jacking or scroll-snap. Keep it token-only (no raw colours outside `styles/tokens.css`, no raw gradients, shadows or CDN), use the vendored tree-shaken D3 subset in `js/vendor/` for visualisations, keep trial-sized verdicts and safety/legal flags visible, keep external links only as numbered citations in the collapsed “Sources & notes” footer, and keep 44px targets, `aria-pressed`/`aria-expanded`/`aria-current` state, visible focus and `prefers-reduced-motion` handling. The Night arc is a full-height dark act whose focal area shares the arc, station buttons (Evening `21:00`, Night `23:00–07:00`, Morning `07:00`) and live example-window caption, followed by a hairline-separated duration beat pairing the sleep-duration bar chart (`Under 7 h +14%`, `7–8 h 0% baseline`, `9+ h +34%`, 79 observational cohorts) with the native collapsed `Caveat` details; the chart is aria-hidden and the existing semantic `<dl class="duration-compare">` stays as its text equivalent and no-JS fallback. The room is numbered hotspots only (no chip row) on an enlarged scene with ambient motion; the popup closes on the active hotspot, outside click, Escape or its close control. Helpers orders Rule out first, the always-visible CBT-I card with `#cbtPath` rendered once inside `buildHelpers()` and its solid path drawn on reveal, then `Levers & supplements` (5 chips, detail) and the takeaway. Its 12 sorted supplement rows show name + one verdict pill only (no bars or flip cards); from `48rem` the selected evidence pane is a sticky right column, below `48rem` it expands inline after the active row, with one selection on wide screens and close-focus return on phones. Progressive reveals, chart draws, ambient loops and press feedback stop under `prefers-reduced-motion`; the mobile bottom bar clears the Night focal view, footer and lifted Top shortcut; a fixed bottom-right Top shortcut appears past one viewport at every width (compact arrow below `64rem`), scrolls to top and focuses `#sleep-title` with `preventScroll`.
- Phase 3 is the Movement pillar at `movement/index.html`: a reference-first page sharing the unified sticky header and three-item Sleep + Movement + Hydration navigation from `styles/app.css` (with Movement current) plus the `styles/pillar.css` content shell, and loading only `../js/app.js` — no page script, D3, charts or Top shortcut. Above the fold: eyebrow `Daily Rhythm · Movement`, visible `<h1>` `Move daily. Stay strong.` and a four-cell lookup panel tinted `--color-card-signal` (Steps `5–7k` steps/day, Aerobic `150 / 75` min/week, Strength `90–119` min/week about `3 × 30–40 min`, Effort `RPE`) with one/two/four columns at base/`36rem`/`64rem`. Below: four collapsed native `<details class="mv-expander">` expanders (`Why steps are the base.`, `Strength that travels.`, `Fitting it into a Singapore day.`, `What counts as enough?`), a visible oxide-kicker safety card (clinician before vigorous exercise with cardiac/joint/balance concerns or chest pain/dizziness/breathlessness), and a collapsed `Sources & notes` footer with four numbered citations (five links: 2026 ACC statement attributed to ACC alone, not ACC/AHA, with its Guideline Central secondary summary; 2026 BJSM resistance prospective cohort study; 2025 ACC CRF analysis; MOH/HPB NPHS 2025) and Singapore units (`steps/day · min/week · days/week · METs`). Keep evidence sized to the cited study, observational links framed as associations, 44px targets, AA contrast in both themes, visible focus, reduced-motion-safe reveal animation, and token-only `styles/movement.css`.
- Phase 4 is the Hydration & Electrolytes pillar at `hydration/index.html`: a reference-first page sharing the unified sticky header and three-item Sleep + Movement + Hydration navigation from `styles/app.css` (with Hydration current) plus the `styles/pillar.css` content shell, and loading only `../js/app.js` — no page script, D3, charts or Top shortcut. Above the fold: eyebrow `Daily Rhythm · Hydration & Electrolytes`, visible `<h1>` `Water first. Salt when you sweat.` and a four-cell lookup panel tinted `--color-card-signal` (Fluids `2–3 L` total water/day, Sodium `<2,000 mg`/day as an upper limit, Sweat days `Sip + salt`, Sick days `ORS`) with one/two/four columns at base/`36rem`/`64rem`. Below: four collapsed native `<details class="hy-expander">` expanders (`How much fluid do you really need?`, `What counts as fluid?`, `Electrolytes: sodium first.`, `Heat, exercise and sick days.`), a visible oxide-kicker safety card (clinician fluid allowance for fluid restriction or diuretics; confusion, fainting, no urine, persistent vomiting/diarrhoea; do not force fluids past thirst), and a collapsed `Sources & notes` footer with five numbered citations (six links: EFSA 2010 water opinion; HealthHub Singapore dehydration guidance; WHO sodium fact sheet + HealthHub Eat Less; 2015 BJSM exercise-associated hyponatraemia consensus; WHO/UNICEF reduced-osmolarity ORS) and Singapore units (`L/day · mg/day · mmol/L · mOsm/L`). Keep EFSA total-water figures, the sodium upper limit and Singapore sodium data attributed, keep sodium as an upper limit not a target, keep drinking to thirst with hyponatraemia guidance visible, reserve ORS for illness rather than sport, and keep 44px targets, AA contrast, visible focus, reduced-motion-safe reveal and token-only `styles/hydration.css`.
- Phase 5 is the Gut & Core Foods pillar at `foods/index.html`: a reference-first page sharing the unified sticky header and three-item Sleep + Movement + Hydration navigation from `styles/app.css` (with no current item, since Gut & Core Foods sits under Inputs & Guardrails outside that Daily Rhythm navigation) plus the `styles/pillar.css` content shell, and loading only `../js/app.js` — no page script, D3, charts or Top shortcut. Above the fold: eyebrow `Inputs & Guardrails · Gut & Core Foods`, visible `<h1>` `Fibre first. Build the plate.` and a four-cell lookup panel tinted `--color-card-signal` (Fibre `25 g+` per day, Produce `400 g+` veg & fruit/day, Protein `1.0–1.2` g/kg/day for older adults, Fermented `Regularly` if tolerated) with one/two/four columns at base/`36rem`/`64rem`. Below: four collapsed native `<details class="fd-expander">` expanders (`How much fibre do you need?`, `What are core foods for a Singapore plate?`, `Protein: how much is enough?`, `Do fermented foods help the gut?`), a visible oxide-kicker safety card (gradual fibre and fluid increase; clinician advice for bowel stricture, IBD, IBS, chronic constipation, kidney disease or warfarin/diabetes medicines; red flags including persistent abdominal pain, vomiting, black or bloody stools or unexplained weight loss; fermented foods are not a gut-disease treatment), and a collapsed `Sources & notes` footer with six numbered citations (six links: WHO 2023 carbohydrate guideline; HealthHub Singapore fibre guidance reviewed 23 Dec 2026; 2025 fibre umbrella review; 2018 psyllium lipid meta-analysis; ESPEN 2014 protein recommendation; 2026 fermented-foods cohort meta-analysis) and Singapore units (`g/day · g/kg/day · g/L · mmol/L`). Keep WHO, HealthHub, psyllium, ESPEN and observational fermented-food findings attributed and sized to their sources, keep fibre increases gradual with visible safety advice, and keep 44px targets, AA contrast, visible focus, reduced-motion-safe reveal and token-only `styles/foods.css`. Make the landing Gut & Core Foods card live with an ochre live border and underline cascade.
- `DESIGN.md` frontmatter is the normative design-token layer (Impeccable/Stitch format). `.impeccable/design.json` is the schemaVersion 2 sidecar and does not duplicate primitives; `styles/tokens.css` mirrors the tokens for CSS. Edit them together and let `node scripts/check.mjs` prove parity. Keep raw colors and font declarations in `tokens.css`; `app.css`, `pillar.css`, `sleep.css`, `movement.css`, `hydration.css`, `foods.css` and `app.js` use custom properties only. Newsreader sets display/titles/values/targets; Public Sans sets body/labels/meta; labels never drop below 0.75rem and focus copy never below 0.875rem. The bundled Latin font subsets do not cover comparison or arrow symbols or subscript digits; use covered glyphs and HTML entities instead, and let the static gate check WOFF2 coverage. `styles/app.css` owns the shared full-width sticky header, unified responsive three-item navigation, `#pillars` scroll margin and narrow-header rules (`27rem`, `24rem`, `21.5rem`) for the landing and every pillar; `styles/pillar.css` owns the pillar content shell, `#sources` scroll margin and footer bottom clearance.
- All local asset and navigation URLs are relative so the site works at a domain root or under a project path. External `https://` links are allowed only for numbered source citations in the footer; every other URL stays relative and must exist. Every page has one `<main>`, one `<h1>`, a logical heading order, a skip link and local font/script/style assets.
- Preserve the landing density contract: at `1280×720`, the three group headers and all seven pillars (six scorecards plus the biomarker panel) fit without scrolling at the compact wide tier; at `390px`, cards stack and markers use two columns, and at or below `24rem` (384px) markers stack in one column, without horizontal overflow. The bento tier (`min-width: 90rem` and `min-height: 66rem`) fills the viewport and ends the footer at `1080px` on `1920×1080`. Keep standalone controls (including the moon/sun + Dark/Light theme toggle — its label hidden with `aria-label` intact below `24rem` on every page — and 44px footer disclosure summary) at 44px, visible focus, AA contrast in both themes and reduced-motion handling. Adding a pillar adds a card; do not hardcode the pillar count in copy. The scorecards use sourced anchors (`7–8 h` sleep reference, `5–7k` steps, `2–3 L` fluids, `25 g+` fibre); list cards carry a short checklist only. Biomarker cards show common targets with units and plain-language purposes; keep the individual-goals disclaimer, Singapore units and single-column citations inside the collapsed native `<details>` “Sources & notes” footer disclosure rather than on the open page. No schematic bands or charts.
- Keep `manifest.json` truthful: include shortcuts, screenshots or routes only when they exist. `sw.js` precaches exactly the files that exist in the current phase; bump `VERSION` whenever a precached asset changes.
- Keep `reference/` ignored; it is local research input and is never deployed.
