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
- The site is one document with 23 sections, not 23 pages. `index.html` is assembled from the standalone sources under `src/` by `scripts/build-book.mjs`; every internal link is a hash. The header picks the destination, a contents rail (or the drawer below `64rem`) maps the pillars, each section carries its own sticky tab row, and every guide page ends with a previous/next pager.
- Desktop (`>= 64rem`): a 248px contents rail beside the editorial column, capped at `30vw` so large text cannot turn it into a third of the page. It lists the three destinations, the five pillars and only the current pillar's three pages, so the whole map fits without a second scrollbar. The Guide's five pillars and the Evidence Atlas's three parts remain sticky horizontal tab rows inside their sections.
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
- The primary nav is three in-page destinations: **Benchmarks · Evidence · Guide**. Below `48em` it is the fixed three-slot bottom bar; from `48em` up the three links sit inline with search, **Contents** and the theme control. The five pillars live under Guide, in the rail and in the contents sheet, not in the primary bar.
- The header carries one **Contents** control below `64rem`; from `64rem` the rail replaces it. Both read the same tree: Benchmarks, Evidence, the Guide, all five pillars and their fifteen pages. Below `64rem` the sheet is a left drawer whose list scrolls under a fixed title and close control, and it opens on the page being read.
- One surface per level: header tabs pick the destination, the rail marks the pillar and the page you are in (the drawer does this below `64rem`), and the sticky `.section-nav` picks a section on the page. The `.subpillar-nav` sibling row exists only below `64rem`, where the rail is hidden; above it the rail's open pillar is the same list.
- The Guide's `.section-nav` is its five pillars; the Evidence Atlas's is Effect vs certainty / Every claim / What changed. Both are sticky horizontal rows with a single line of tabs that scroll sideways rather than wrapping. A pillar hub's row is its three doors plus the hub; a sub-page's row is that page's own sections.
- The sticky row is in the section, so it can only stick while its section is on screen. It sits at the measured header height; `--sticky-top` is header + 12px, and every tab target carries a `scroll-margin-top` equal to the row's height, so anchors land below the row while a section lands just under the header. Large text drops the row out of sticky flow (container query on the root font size) instead of eating the view.
- Pillar pages carry a `.subpillar-nav` labelled index below `64rem` — the pillar plus its three focus pages — with the current page underlined via `aria-current="page"`. From `64rem` the rail's open pillar lists those three pages and the pillar row itself is the way up, so the index is hidden there. Both are generated from `scripts/site-map.mjs` by `scripts/build-book.mjs`, so they cannot drift from the section tree. The index keeps 44px targets and wraps without overflow; the rail's rows are 44px too.
- Pillar hubs carry a `.pillar-hub-grid` of full-width door rows, one per sub-page: page number, sub-pillar title, the question it answers, a three-item **Inside this page** list, and a first action deep-linked into that page. The door holds enough to decide whether to open it, so the hub is a decision surface rather than a link list. Each door link carries an `aria-label` naming the destination, because the visible action ("Start with…") does not. The Guide keeps the five-card `.pillar-grid`; each card and each page link is a hash into that pillar's section.
- `.priority-links` is a reference row: citations (WHO, HSA, NIH), secondary cross-links into another chapter, or a single call to action. It is small underlined text, so it reads as "further reading". It must never be the primary way into a pillar's sub-pages — that is what `.pillar-hub-grid` doors are for. Hubs once duplicated their own doors this way, which made three whole pages look like footnotes.
- Action pages open with a `.dash-strip` (three tiles), then numbered Story Beats. Every action page closes its main beat with a `.synergy-strip`.
- `.synergy-strip`: three equal columns separated by a 1px `--hair` grid gap on `--surface` — **Best timing**, **Pair with**, **Space apart / avoid**. It stacks to one column below `48rem`. Labels use a coloured dot plus words, never colour alone.
- `.tier-grid`: a four-column hairline grid (movement name + Gentle / Standard / Progression) used for all-ages calisthenics. It stacks on phones and each cell prefixes its `data-tier` label.
- `.pillar-grid` and `.pillar-card`: the Guide's five controllable domains, each with a number, a one-line action and an in-page link to the pillar section.
- `.rhythm-map`: three day-part sections (Morning, Afternoon, Evening), each with one mono header and a hairline-timed list of stops. Time labels sit in an `8rem` column and never wrap, so every card title starts on the same baseline and every time label aligns with the section heading. The stops stack at the narrowest widths so long words cannot push past the viewport.

## Healthspan index

The Guide opens with `.healthspan-board`, the identity's one signature object. The homepage is the benchmark board instead: no form, no saved state and no personal data. The board is not a decorative hero; it is the reference, measured.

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
- Cards are `--surface` rectangles with a soft shadow and a 10–12px radius. Full hairlines are reserved for data tables, row separators and focus states; pills stay fully round.

## Theme toggle

`js/theme.js` runs in `<head>` before stylesheets, so there is no flash of the wrong theme. It is a classic self-hosted script (no inline JS, CSP-safe), under 2 KB. State cycles **Auto → Light → Dark → Auto**, stores only an explicit override in `localStorage` (`ml-theme`), and updates `documentElement.dataset.theme`, `data-theme-active`, `<meta name="theme-color">` and the button's accessible label/`aria-pressed`. Auto follows `prefers-color-scheme` live. The button is hidden until the script wires it, and is a 44px target with a sun/moon icon.

## Singapore longevity narrative architecture

The Guide is the argument, not a directory:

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
- There is one document, so there are no cross-document view transitions to coordinate. Theme, search, sheet and scroll state survive a section jump by construction.
- The frosted top bar uses a `::before` layer with `backdrop-filter`; never put `backdrop-filter` directly on the header because it would capture the fixed bottom tab bar as a containing block.
- An installed window (`[data-display="standalone"]`, set by `js/theme.js` before first paint) swaps the wordmark for an app bar: a back control to the pillar index or the Guide, an eyebrow naming the parent, and the section title, all driven by `data-app-*` on each section and updated by the same scrollspy that marks the rail. Root destinations show the icon instead of a back control. The reading-progress line sits below `env(safe-area-inset-top)` instead of behind the notch, and `overscroll-behavior-y: contain` stops the rubber-band.
- Every `<dialog>` opened with `showModal()` gets one history entry, and a popstate closes it before the jump logic runs, so the Android back gesture and the browser back button dismiss a sheet instead of leaving the page. The palette and the contents drawer share this.
- The manifest ships `any`, real `maskable` (mark inside the 80% circle) and `monochrome` icons, install-dialog screenshots, `launch_handler` and the iOS launch images. Do not declare `display_override` modes the app does not implement: `window-controls-overlay` put the desktop window buttons over the header. Regenerate assets with `npm run icons` and `npm run screenshots` after changing `favicon.svg` or `icons/mark.svg`.
- Installed mode uses a matching `theme-color` (kept in step with light/dark by `js/theme.js`) and an offline status pill.
- Updating the app must never dead-end. `js/register-sw.js` messages the waiting worker with `SKIP_WAITING`, then checks after three seconds whether that worker actually left the queue; if it did not, the page unregisters and reloads so the next load installs the current release. The service worker claims clients before any cache cleanup and calls `skipWaiting()` before consulting `waitUntil`, so activation cannot be blocked by storage work or by the shape of the message event. Never reintroduce a blind retry loop.

## Motion

Use `--dur-micro` (140ms), `--dur-state` (220ms) and `--dur-sheet` (280ms) with `--ease-spring` or `--ease-out`. Stagger entrances by about 60ms. Animate only transform and opacity. Anything decorative is gated behind `prefers-reduced-motion: no-preference`. Never animate numbers that must be read precisely.

## Claim ledger and ranked decisions

Both the Guide shortlist and the Evidence Atlas come from one ledger, never hand-edited. `scripts/data/claims.json` holds one entry per claim; `npm run decisions` rewrites the block between `<!-- @decisions:start -->` and `<!-- /decisions:end -->` in `src/guide/index.html`, and `npm run atlas` rewrites `<!-- @atlas:start -->` in `src/evidence/index.html`. `npm run book` then assembles both into `index.html`. A claim that appears on both surfaces is the same object, so its wording, grade and sources cannot drift.

- **Score, not opinion.** Each entry carries four integers from 1 to 5 — effect on a hard outcome, certainty of the evidence, cost, and ease. Rank is their geometric mean, so one weak axis drags an item down and nothing ranks on enthusiasm alone. The formula and every score are stated on the page.
- **Evidence is visible, not footnoted.** Each row wears a `.verdict-badge` (`verdict-strong`, `verdict-moderate`, `verdict-limited`) and carries its sources inside the row's `<details>`. A source carries a type (guideline, review, trial, cohort, agency) and a year, so a reader can see what kind of support it is.
- **The benchmark board is rendered, not hydrated.** `scripts/data/benchmarks.json` is the single source of truth for eight markers (blood pressure, waist, fasting glucose, HbA1c, LDL-C, triglycerides, ApoB, Lp(a)). `npm run benchmarks` rewrites the block between `<!-- @benchmarks:start -->` and `<!-- /benchmarks:end -->` in `src/index.html`, and `npm run book` carries it into the document. Each row carries Gold, Watch and Act ranges, one first fix, a link into the relevant page and one HTTPS guideline source. The homepage has no form, no inputs and no saved state; it must stay readable without JavaScript.
- **Rendered, not hydrated.** Both blocks are static HTML — `.priority-list` in the Guide, `.atlas-list` in the Atlas — so they work with JavaScript disabled, survive crawlers and contribute no layout shift. Reuse `.priority-list`, `.filter-pill` and `.verdict-badge`; do not add a parallel component set.
- **The audit owns it.** `scripts/audit.mjs` validates every claim, rejects a duplicate id, a non-https source or an unknown verdict/type, and compares the whole rendered block byte for byte with the current data. A stale block fails `make audit` instead of shipping an old ranking.
- **Budget.** The one document is capped at a 180 KB compressed critical path: `index.html`, its CSS and eager JS gzipped, plus the fonts and any eager image bytes. `tests/performance.spec.js` computes that budget from the built file and also reports the raw transfer, which is not enforced because the local server does not gzip. Eager JS stays under 27 KB; the tracker dashboard loads lazily when its section is reached. Lazy-load or trim before adding weight, and never raise the ceiling to cover a careless addition.

## Evidence Atlas

`/evidence/` is the flagship reference route and the visual counter-argument to a storefront health site: a ledger, not a library of promises.

- **The matrix is the signature.** A 5×5 plot of effect (vertical) against certainty (horizontal), one dot per claim, coloured by verdict: signal green for yes, oxide for consider, mute for skip. Axes carry integer ticks and mono titles. Dot offsets inside a shared cell are deterministic, so the SVG is reproducible and reviewable in a diff.
- **The list is the accessible record.** Every claim repeats its matrix position as text: pillar, outcome class, shortlist status, both badges, the four scores, then `<details>` with the rationale, the Singapore note, the caveat and typed sources. A dot is never the only carrier of its claim.
- **Filters are enhancement, with one hierarchy.** `js/atlas.js` filters by pillar, verdict and free text, re-sorts by rank/certainty/effect/cost, reports the visible count in `aria-live`, and mirrors state into the query string. Pillar chips are the primary filter; the verdict group is a secondary refinement, labelled in mono and tinted rather than filled. With JavaScript off, all rows remain in rank order and a `<noscript>` note says so.
- **The changelog is part of the page.** Date, what moved, and a link to the affected claim. A re-rank without an entry is a bug.
- **Links are rewritten, not hand-written.** The ledger stores links relative to the old route tree; the assembler resolves each one to its section hash and the section's own id map. The renderer does not need to know the document layout.

## Command palette

Search across every section of the one document, without a server and without paying for it on first load.

- **Two-stage loading.** `js/search.js` is the only thing every page loads (~1 KB): it inserts the 44 px trigger into `.header-tools` and wires `Cmd/Ctrl+K` and `/`. The palette module and `js/data/search-index.json` are fetched on the first open, so they never count against a route's first-load budget.
- **The index is derived, never edited.** `npm run search-index` builds `js/data/search-index.json` from the rendered `<h2>`/`<h3>` ids, so a heading cannot exist in search but not on the page. `scripts/audit.mjs` rebuilds it in memory and fails when the committed copy differs.
- **ARIA combobox.** The input owns `aria-activedescendant`, results are `role="option"` inside a `role="listbox"`, and Enter follows the highlighted destination. Escape closes explicitly: a `type="search"` input otherwise consumes Escape to clear itself.
- **Word-boundary ranking.** A heading that *starts* with the query outranks a mid-word hit, so `apo` finds "ApoB" before "Sing**apo**re".
- **Offline.** The loader, palette and index are precached, so search works in the installed app.
- **Path resolution.** The index is fetched through `new URL(..., import.meta.url)` and every result is a section hash, so the palette works at the site root and under a project path.

## Responsive and accessibility contract

- Verify 390px and 1440px with zero horizontal overflow. No nested scroll traps; horizontal scroll-snap decks are contained to the deck.
- Keyboard: skip link first, visible focus, active section marked with `aria-current="location"`.
- Contrast: AA or better in all verdict, tag, card and navigation states.
- Keep `CLS <= 0.1`, the compressed critical path under 180 KB and eager JS under 27 KB (the theme bootstrap, service-worker glue, section navigation, search loader and the Atlas/filter/interaction modules; the tracker dashboard and the dated HbA1c log load lazily).
- Preserve browser records and their original units. Singapore report units are the default; unit selection labels the value and never converts it.
- The tracker never asks for per-field unit confirmation. A value outside the plausible range for the selected unit raises a non-blocking inline warning with a one-tap unit switch, and saved values carry an `Optimal` / `Borderline` / `Elevated` pill from the documented bands. Clearing saved data is a two-step inline action, never `window.confirm`.
- Long supermarket and supplement lists carry a zero-dependency filter bar (`js/filter-list.js`): visible search label, `aria-pressed` filter pills, and a live result count. Wide infographics and 4+ column tables scroll inside their figure with a right-edge cue; compact tables fit natively.
