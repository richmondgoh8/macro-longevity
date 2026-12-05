# Macro Longevity design

An instrument-grade editorial system built as a five-pillar evidence book. The surface is clinical but not cold: near-black ink on paper, hairline rules, generous breathing room and data that is labelled like a measurement, not decorated like a dashboard. It stays dependency-free HTML, shared CSS, browser-native modules and local assets.

The identity device is the **healthspan gap**: 83.9 years lived, 72.9 in good health, 11.0 lost. The gap bar repeats wherever the argument needs a number, and the bracket mark is its smallest form.

## Editorial palette

Defined in `css/variables.css` with backward-compatible aliases. Light is the default; dark follows `prefers-color-scheme` until the reader chooses otherwise.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--paper` | `#f3f5f4` | `#0b1210` | page canvas |
| `--surface` | `#ffffff` | `#121c18` | card and panel surface |
| `--ink` | `#0b1210` | `#e6efe9` | primary text |
| `--ink2` | `#25312c` | `#c2d0c8` | body text |
| `--mute` | `#5d6b64` | `#93a59b` | secondary text |
| `--hair` | `#c3cdc8` | `#2a3a33` | structural 1px rules |
| `--accent` | `#0a7c5a` | `#4fd1a6` | signal green, action colour |
| `--accent-text` | `#065c43` | `#7fe3c0` | accessible accent text |
| `--accent-2` | `#c24a1e` | `#e07a4f` | oxide: years lost and cautions |
| `--accent-2-text` | `#8f3412` | `#f0a985` | accessible oxide text |

Dark tokens apply through `@media (prefers-color-scheme: dark)` on `:root:not([data-theme="light"])` and through `:root[data-theme="dark"]`. Verdict pills, warning panels and frosted chrome carry dark-safe ink and border values that meet AA. `--on-accent` is the only text colour allowed on an accent fill; it is light in light mode and near-black in dark mode.

No glassmorphism or decorative gradients sit over numbers. Surfaces are flat; hierarchy comes from type scale, hairlines and whitespace. Cards are rectangles with a 1px rule, not floating rounded tiles. The signal green is an action and data colour; the oxide is reserved for years lost, cautions and the gap. In dark mode SVGs sit on a softened clinical mat (`#e3e8e6`) with a mild brightness/contrast reduction so their dark ink stays readable without glare.

## Typography

All fonts are self-hosted Latin-subset `.woff2` files in `fonts/`, so strict CSP and offline caching hold. Two families carry the whole app: a grotesque for everything that speaks, and a mono for everything that measures.

| Token | Family | Use |
| --- | --- | --- |
| `--font-display` | Archivo 400–700 variable | `h1`, `h2`, wordmark, card titles, `.pull-quote`, `.synergy-col b` |
| `--font-sans` | Archivo 400–700 variable | body, tables, every numeral and every control |
| `--font-mono` | IBM Plex Mono 400/500 | kickers, badges, step labels, metadata, source counters, chart captions |

- No serif family and no third text face. The instrument voice is mono uppercase; the prose voice is Archivo. A mono label is always short: one line, never a paragraph, never a number that must be compared in a column (those use Archivo tabular figures).
- `h1`: `clamp(2.35rem, 4.5vw, 4.05rem)`, weight `600`, line-height `0.99`, tracking `-0.035em`, max `15ch`. The grotesque sets tighter than the old serif, so the headline holds two or three lines in the hero column.
- `h2`: `clamp(1.9rem, 3.1vw, 2.65rem)`, weight `600`, line-height `1.07`, tracking `-0.03em`. `.story-beat > h2` stays tighter than body.
- `h3`: sans 600, `1.25rem`, line-height `1.3`; section-level `h3` gets `margin-block: 2rem 0.75rem`.
- Body: `clamp(1rem, 0.96rem + 0.25vw, 1.0625rem)` at weight `400`, line-height `1.62`, `text-rendering: auto`; rely on the platform rasteriser instead of forced grayscale smoothing.
- Prose measure `66ch`; beat measure `56ch`.
- Keep `strong`/`b` at 600 for a crisp contrast from 400 body text; never request 700. Archivo has no optical-size axis, so headline tracking is set by the rules above, not by `font-optical-sizing`.

### Figures

Two figures rules, and the boundary between them matters:

- **Display figures** — one decisive value on its own (`.big-num`, `.hb-fig b`, `.stat-strip b`, `.dash-strip b`) use `proportional-nums lining-nums` in Archivo 600 at line-height `1`. Tabular widths open visible gaps around a `1`, which reads as a broken layout at 60–90px.
- **Column and typed figures** — `.num-col`, saved readings, history scales, rhythm times, chapter and beat numbers, source counters, inputs, selects and the filter search use `tabular-nums lining-nums`, so digits hold position as values change.
- The mono face sets labels and counters, never a display figure. A 60px mono number reads as a terminal, not an instrument panel.
- Unit suffixes inside a figure are `<small>` at `0.75rem`, never at figure size.

### Labels

- Instrument-label voice: IBM Plex Mono 500, `0.62–0.76rem`, tracking `0.06–0.13em`, uppercase. Kickers and metadata sit at the wider end; badge text at the tighter end. Anything below `0.58rem` is reserved for source lines and chart captions, never for an action.
- Mono is a signal, not a costume: use it for the step label, the evidence badge, the date and the source counter. Body copy, navigation labels and headlines stay Archivo.
- A label is never the only carrier of meaning: verdict and evidence pills always include words.

- Dark mode softens ink to `--ink` `#dce6e2` and `--ink2` `#c0cec8`, adds `letter-spacing: 0.01em` to body copy and dims infographic art with `filter: brightness(0.92) contrast(0.96)` to cut halation and glare.
- Micro-text floor: `0.75rem` (12px) for badges, eyebrows, chapter numbers and labels. Secondary copy is `0.85–0.9rem` in `--ink2`, not `--mute`.
- Preload Archivo and IBM Plex Mono 400 only. All fonts use `font-display: swap`.
- Font budget: three files, about 56.5 KB — Archivo variable (35 KB), Plex Mono 400 (15 KB) and Plex Mono 500 (7 KB). This replaces the 68 KB Baskerville + Inter pair and leaves more room under the 180 KB route ceiling, which the local uncompressed test measures. Re-derive the ceiling with `npm run test:perf` before adding a weight or a family.

## Layout grammar

- `.wrap`: `min(100% - 2rem, 80rem)`.
- Desktop (`>= 64rem`): sticky left story rail (`16.5rem`), 12-column editorial content area and a thin reading-progress bar.
- `.editorial-grid`: 12 columns, `24px` gap, one column below `900px`.
- `.bottom-line`: 7-column prose + 4-column emphasis split, separated by a vertical hairline. `.big-num` carries the chapter's one decisive figure.
- `.pillars`: two open columns with hairline tops. Narrative frames contrast **Wrong framing** (oxide) with **Winning story** (signal green) inside `.frame-compare`.
- `.pull-quote`: hairlines top and bottom, Archivo 500 at `1.25` line-height, tracking `-0.02em`, max `28ch`. No italic file ships, so a pull quote is never set in a synthesised italic.
- `.editorial-table`: no container box. Archivo 600 heads, 1.5px ink header rule, hairline row rules, `.num-col` for tabular figures. The lead column takes `20%` so auto layout cannot give the middle column every pixel and force a short label such as `Unsweetened` to break mid-word.
- `.caveats-grid`: three hairline-topped caveats; one column below `900px`.
- `.sources-list`: zero-padded CSS counters (`01`, `02`) with hairline rows.
- `figure.viz` / `.infographic-card`: clean SVG directly on paper with a `.fig-title` and muted caption, never a tinted card wrapper. In dark mode the image receives a light editorial mat (`--svg-mat`) and `0.75rem` padding.
- `.img-wrap`: a `10px` editorial photography frame. Photography is a document, not a rounded card.
- `.panel`: open by default (hairline top, no box). Cards inside `.card-grid` and `.priority-grid` get a bordered `--surface` box with `--radius-md` so two-column groups read as separate objects. `.results`, `.data-panel`, `.routine-card`, `.safety-panel` and `.evidence-panel` keep their stronger surfaces.
- `.dash-strip`: a 3–4 tile summary band at the top of a chapter (or above a section). Each tile carries a small sans step label, one decisive figure or phrase, and a short detail. Arrows appear only at `>= 48rem`.
- Below `48rem`, horizontal decks and tables carry a visible `Swipe →` hint; swap cards peek at `min(84%, 20rem)`.
- Below `60rem`, the primary nav is the fixed five-slot bottom bar: **Nutrition · Movement · Sleep · Biomarkers · Protection**. Overview stays one tap away on the wordmark and the Chapters trigger sits in the top header next to the theme toggle. The Chapters sheet lists all five pillars and fifteen sub-pillars.
- Below `64rem`, the story rail is a compact in-flow "On this page" pill strip, never sticky; only the desktop left rail sticks. The strip wraps its pills instead of scrolling horizontally, so the last destination is never clipped mid-word.
- On the desktop rail, section links align left and read as a list. They are built from `.button`, so the rail must reset `justify-content`, or the centred button label wins.
- At `>= 60rem`, all six pillar links sit inline in the header and the Chapters trigger defers to the story rail on desktop.
- Sub-pillar pages open with a `.subpillar-nav` strip: a `← {Pillar} overview` back link plus the three focus pills. Hubs carry no strip; their problem cards are the navigation. The strip wraps without overflow below `48rem` and marks the active focus with `aria-current="page"`.
- Pillar hubs carry a `.pillar-hub-grid` of full-width door rows, one per sub-page: page number, sub-pillar title, the question it answers, a three-item **Inside this page** list, and a first action deep-linked into that page. The door holds enough to decide whether to open it, so the hub is a decision surface rather than a link list. Each door link carries an `aria-label` naming the destination, because the visible action ("Start with…") does not. The Overview keeps the five-card `.pillar-grid` linking to the hubs.
- `.priority-links` is a reference row: citations (WHO, HSA, NIH), secondary cross-links into another chapter, or a single call to action. It is small underlined text, so it reads as "further reading". It must never be the primary way into a pillar's sub-pages — that is what `.pillar-hub-grid` doors are for. Hubs once duplicated their own doors this way, which made three whole pages look like footnotes.
- Action pages open with a `.dash-strip` (three tiles), then numbered Story Beats. Every action page closes its main beat with a `.synergy-strip`.
- `.synergy-strip`: three equal columns separated by a 1px `--hair` grid gap on `--surface` — **Best timing**, **Pair with**, **Space apart / avoid**. It stacks to one column below `48rem`. Labels use a coloured dot plus words, never colour alone.
- `.tier-grid`: a four-column hairline grid (movement name + Gentle / Standard / Progression) used for all-ages calisthenics. It stacks on phones and each cell prefixes its `data-tier` label.
- `.pillar-grid` and `.pillar-card`: the Overview's five controllable domains, each with a number, a one-line action and a chapter link.
- `.rhythm-map`: a hairline-timed list of the day (wake → meals → strength → wind-down) with tabular time labels in a `9rem` column, so `21:30 · WIND-DOWN` stays on one line; one column on phones.

## Healthspan index

The Overview opens with `.healthspan-board`, the identity's one signature object. It is not a hero illustration; it is the argument, measured.

- Three figures in one row: **83.9** years lived (SingStat 2025), **72.9** healthy years (WHO HALE 2023), **11.0** years lost. Each figure is Archivo 600 proportional lining figures with a mono unit and a mono definition underneath.
- The gap bar is 87% signal green and 13% oxide, with `72.9 in good health` set inside the green segment. The oxide segment carries no label at 390px; the legend names it. A second segment is never added.
- The source line is mandatory and sits inside the board: population, years and both sources. A screenshot of the board must remain defensible without the page around it.
- `.target-row` beneath the hero carries three weekly targets (aerobic 150–300 min, strength 90–119 min, sleep 7–8 h). It is a row of defined figures, not a card grid.
- Never animate the gap bar or its numbers. It is a reading, not a progress bar.

## Instrument components

- `.verdict-badge` and evidence tiers are mono, uppercase and square (`--radius-sm`). The words carry the verdict; colour reinforces it.
- Kickers, `.beat-num`, `.chapter-num`, `.dash-step`, `.decision-meta` and source counters are mono. Body, nav and headlines are Archivo.
- Buttons are square with a 1px rule. The primary action is a green fill with near-black text in dark mode and light text in light mode (`--on-accent`).
- Desktop navigation marks the current pillar with a 2px bottom rule, not a filled pill. The filled pill remains the mobile bottom-bar state.
- Cards are `--surface` rectangles with a hairline; radius never exceeds `8px` except pills and the image frame.

## Theme toggle

`js/theme.js` runs in `<head>` before stylesheets, so there is no flash of the wrong theme. It is a classic self-hosted script (no inline JS, CSP-safe), under 2 KB. State cycles **Auto → Light → Dark → Auto**, stores only an explicit override in `localStorage` (`ml-theme`), and updates `documentElement.dataset.theme`, `data-theme-active`, `<meta name="theme-color">` and the button's accessible label/`aria-pressed`. Auto follows `prefers-color-scheme` live. The button is hidden until the script wires it, and is a 44px target with a sun/moon icon.

## Singapore longevity narrative architecture

The Overview is the argument, not a directory:

1. **Hero** — control what moves healthspan today; the five proven domains and the evidence date.
2. **Bottom line** — the `10–11 yrs` late-life disability gap and the healthspan goal.
3. **Singapore's silent burden** — NPHS 2024 prevalence, five core conditions, GBD 2023 drains and Tier 2 risks.
4. **Five controllable pillars** — Nutrition, Movement, Sleep, Biomarkers and Protection, each linking to its pillar hub.
5. **Daily Rhythm & Synergy Map** — a timed day (wake, oats, lunch, strength, dinner, wind-down) with direct links into the relevant sub-pillar pages and the four spacing rules that stop the pieces clashing.
6. **Ranked priority list** — screening, visceral fat and fitness, three dietary levers, pharmacotherapy without delay, cancer screening and sleep.
7. **What we are not chasing** — taurine/NMN, cold plunges and red-light beds, biological-age clocks and CGMs for healthy people.
8. **Caveats and primary sources** — surrogate versus hard outcomes, individual targets, association versus causation.

Each pillar hub states one thesis, three targets and three problem cards. The fifteen sub-pillar pages carry one job each: **Nutrition** (meals, label audits, supplements and timing), **Movement** (walking and VO₂, home calisthenics, bone loading), **Sleep** (circadian anchors, sleep-aid evidence, bedroom and travel/shift recovery), **Biomarkers** (lipids and ApoB, glucose and HbA1c, the private tracker and Singapore screening) and **Protection** (illness and sick-day recovery, skin and UV, food and packaging safety). The chapter sheet mirrors this tree exactly.

## Evidence tiers

| Pill | Meaning | Tokens |
| --- | --- | --- |
| `Strong` | Consistent human evidence for a meaningful outcome | `--tier-strong-*` |
| `Moderate` | Conditional or moderate evidence, or a surrogate benefit | `--tier-moderate-*` |
| `Limited` | Small or short trials; a low-risk trial may be reasonable | `--tier-limited-*` |
| `Unproven / Skip` | No reliable human evidence, or meaningful risk | `--tier-unproven-*` |

Reuse `.verdict-badge` with `.verdict-strong`, `.verdict-moderate`, `.verdict-limited` or `.verdict-unproven`. Taurine carries `Unproven / Skip` in both the Sleep and Supplements chapters. The pill always carries words.

## Verdict language

| Pill | Meaning | Tokens |
| --- | --- | --- |
| `EAT MORE` / `YES` | consistent benefit, low risk | `--verdict-yes-*` |
| `SMART SWAP` / `CONSIDER` | better replacement, not a ban | `--verdict-swap-*` |
| `LIMIT / SKIP` | weak evidence or meaningful risk | `--verdict-skip-*` |

Never encode a verdict by colour alone: the pill always carries words. Lowering a lab number is not the same as preventing a heart attack; say so wherever supplements or statins appear.

## Infographic art direction

- Palette only: paper `#f3f5f4` (or transparent), ink `#0b1210`, ink2 `#25312c`, mute `#5d6b64`, hair `#c8d3cd`, signal green `#0a7c5a` / `#065c43`, oxide `#c24a1e` / `#8f3412`.
- Charts use a `560–620px` viewBox so labels stay legible at `390px`. Labels are `>= 13px`; primary labels are `13–14px`. No dead bottom whitespace. Below `48rem` a wide infographic scrolls horizontally inside its figure with a visible focus ring rather than shrinking its labels below legibility.
- Editorial horizontal bar charts: left-aligned bold label and muted subtitle, ink zero axis, hairline vertical gridlines, signal-green primary bars, oxide highlight bars and right-aligned tabular data labels.
- Every SVG has an explicit `viewBox`, no raster embeds, no external fonts, and stays lean. Regenerate with `npm run infographics`.
- Every `<img>` has explicit `width` and `height`, `loading="lazy"` below the fold, and either a useful `alt` or an empty `alt` paired with a visible `<figcaption>`.

## Native-feel PWA chrome

- Frosted top app bar and bottom tab bar use `--surface-glass-strong`, `backdrop-filter: blur(...) saturate(...)` and `env(safe-area-inset-*)`.
- Every interactive control is at least 44×44px. Use `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation`, and `user-select: none` on navigation chrome.
- The chapter drawer is a native `<dialog>` with `overscroll-behavior: contain`, rounded top corners and a drag handle.
- Cross-document view transitions are progressive and desktop-only (`min-width: 64rem`) so the snapshot layer cannot create transient overflow on phones.
- The frosted top bar uses a `::before` layer with `backdrop-filter`; never put `backdrop-filter` directly on the header because it would capture the fixed bottom tab bar as a containing block.
- Installed mode uses `display_override`, a matching `theme-color` and an offline status pill.
- Updating the app must never dead-end. `js/register-sw.js` messages the waiting worker with `SKIP_WAITING`, then checks after three seconds whether that worker actually left the queue; if it did not, the page unregisters and reloads so the next load installs the current release. The service worker claims clients before any cache cleanup and calls `skipWaiting()` before consulting `waitUntil`, so activation cannot be blocked by storage work or by the shape of the message event. Never reintroduce a blind retry loop.

## Motion

Use `--dur-micro` (140ms), `--dur-state` (220ms) and `--dur-sheet` (280ms) with `--ease-spring` or `--ease-out`. Stagger entrances by about 60ms. Animate only transform and opacity. Anything decorative is gated behind `prefers-reduced-motion: no-preference`. Never animate numbers that must be read precisely.

## Claim ledger and ranked decisions

Both the Overview shortlist and the Evidence Atlas come from one ledger, never hand-edited. `scripts/data/claims.json` holds one entry per claim; `npm run decisions` rewrites the block between `<!-- @decisions:start -->` and `<!-- /decisions:end -->` in `index.html`, and `npm run atlas` rewrites `<!-- @atlas:start -->` in `evidence/index.html`. A claim that appears on both surfaces is the same object, so its wording, grade and sources cannot drift.

- **Score, not opinion.** Each entry carries four integers from 1 to 5 — effect on a hard outcome, certainty of the evidence, cost, and ease. Rank is their geometric mean, so one weak axis drags an item down and nothing ranks on enthusiasm alone. The formula and every score are stated on the page.
- **Evidence is visible, not footnoted.** Each row wears a `.verdict-badge` (`verdict-strong`, `verdict-moderate`, `verdict-limited`) and carries its sources inside the row's `<details>`. A source carries a type (guideline, review, trial, cohort, agency) and a year, so a reader can see what kind of support it is.
- **Rendered, not hydrated.** Both blocks are static HTML — `.priority-list` on the Overview, `.atlas-list` in the Atlas — so they work with JavaScript disabled, survive crawlers and contribute no layout shift. Reuse `.priority-list`, `.filter-pill` and `.verdict-badge`; do not add a parallel component set.
- **The audit owns it.** `scripts/audit.mjs` validates every claim, rejects a duplicate id, a non-https source or an unknown verdict/type, and compares the whole rendered block byte for byte with the current data. A stale block fails `make audit` instead of shipping an old ranking.
- **Budget.** Route transfer is capped at 180 KB. It was raised from 160 KB deliberately, not because trimming failed: the first-load features were already built, the remaining overshoot was a few hundred bytes, and the alternative was deleting working code. Treat the new ceiling the same way — lazy-load or trim before adding weight, and never raise it to cover a careless addition.

## Evidence Atlas

`/evidence/` is the flagship reference route and the visual counter-argument to a storefront health site: a ledger, not a library of promises.

- **The matrix is the signature.** A 5×5 plot of effect (vertical) against certainty (horizontal), one dot per claim, coloured by verdict: signal green for yes, oxide for consider, mute for skip. Axes carry integer ticks and mono titles. Dot offsets inside a shared cell are deterministic, so the SVG is reproducible and reviewable in a diff.
- **The list is the accessible record.** Every claim repeats its matrix position as text: pillar, outcome class, shortlist status, both badges, the four scores, then `<details>` with the rationale, the Singapore note, the caveat and typed sources. A dot is never the only carrier of its claim.
- **Filters are enhancement.** `js/atlas.js` filters by pillar, verdict and free text, re-sorts by rank/certainty/effect/cost, reports the visible count in `aria-live`, and mirrors state into the query string. With JavaScript off, all rows remain in rank order and a `<noscript>` note says so.
- **The changelog is part of the page.** Date, what moved, and a link to the affected claim. A re-rank without an entry is a bug.
- **Route depth changes paths, not patterns.** The Atlas is one level deep, so its links to claims are prefixed `../`; the renderer owns that prefix rather than the data file. Keep local routes in the ledger relative to the site root and let each builder adapt them.

## Command palette

Search across every page and section from any route, without a server and without paying for it on first load.

- **Two-stage loading.** `js/search.js` is the only thing every page loads (~1 KB): it inserts the 44 px trigger into `.header-tools` and wires `Cmd/Ctrl+K` and `/`. The palette module and `js/data/search-index.json` are fetched on the first open, so they never count against a route's first-load budget.
- **The index is derived, never edited.** `npm run search-index` builds `js/data/search-index.json` from the rendered `<h2>`/`<h3>` ids, so a heading cannot exist in search but not on the page. `scripts/audit.mjs` rebuilds it in memory and fails when the committed copy differs.
- **ARIA combobox.** The input owns `aria-activedescendant`, results are `role="option"` inside a `role="listbox"`, and Enter follows the highlighted destination. Escape closes explicitly: a `type="search"` input otherwise consumes Escape to clear itself.
- **Word-boundary ranking.** A heading that *starts* with the query outranks a mid-word hit, so `apo` finds "ApoB" before "Sing**apo**re".
- **Offline.** The loader, palette and index are precached, so search works in the installed app.
- **Path resolution.** The index is fetched through `new URL(..., import.meta.url)`: a document-relative path would break on nested pages.

## Responsive and accessibility contract

- Verify 390px and 1440px with zero horizontal overflow. No nested scroll traps; horizontal scroll-snap decks are contained to the deck.
- Keyboard: skip link first, visible focus, active section marked with `aria-current="location"`.
- Contrast: AA or better in all verdict, tag, card and navigation states.
- Keep `CLS <= 0.1`, route transfer under 180 KB and route JS under 26 KB (the heaviest route carries the dashboard, screening data, range feedback and the pre-paint theme bootstrap; the dated HbA1c log loads lazily).
- Preserve browser records and their original units. Singapore report units are the default; unit selection labels the value and never converts it.
- The tracker never asks for per-field unit confirmation. A value outside the plausible range for the selected unit raises a non-blocking inline warning with a one-tap unit switch, and saved values carry an `Optimal` / `Borderline` / `Elevated` pill from the documented bands. Clearing saved data is a two-step inline action, never `window.confirm`.
- Long supermarket and supplement lists carry a zero-dependency filter bar (`js/filter-list.js`): visible search label, `aria-pressed` filter pills, and a live result count. Wide infographics and 4+ column tables scroll inside their figure with a right-edge cue; compact tables fit natively.
