# Macro Longevity

A local-first preventive-health app for Singapore. It works as a static website and as an installable web app on supported devices.

The site ships as **one document** with 23 sections. Every internal link is a hash, so a reader never leaves the page; the header, contents sheet and per-section tab rows move between sections. The standalone sources stay under `src/` and are assembled into `index.html` at build time.

| Section | What it holds |
| --- | --- |
| Benchmarks | Eight health-report markers with Gold, Watch and Act ranges, one first fix for each, and the guideline behind it. Static: no form, no saved data. |
| Evidence | The claim ledger: every claim graded, scored and sourced, with the changelog and the effect-vs-certainty matrix. |
| Guide | The five controllable pillars, the daily rhythm and synergy map, the **ranked decisions**, and what experimental hype to skip. |
| Nutrition | Daily meals and eating out, supermarket and label audits, supplements and timing. |
| Movement | Walking and cardio fitness, home strength and calisthenics, bone density and loading. |
| Sleep | Circadian and behavioural anchors, sleep-aid evidence, bedroom and travel/shift recovery. |
| Biomarkers | Lipids and ApoB, glucose and HbA1c, the private tracker and Singapore screening. |
| Protection | Illness and sick-day recovery, skin and UV, food and packaging safety. |

Give each topic one home based on the decision the reader needs to make, and keep urgent actions easy to reach on mobile and offline.

## Run and verify

Run `make run` and open `http://127.0.0.1:8081/`. For a different port, run `make run PORT=8090`. `make serve` is an alias. The deployed app uses HTML, shared CSS, and native ES modules. It requires no runtime packages.

For development, use Node.js 22 or newer.

```sh
npm ci
npx playwright install --with-deps chromium
npm run build
make audit
npm run site
npm run test:node
npm run format:check
npm run test:quick
npm run test:visual
npm run test:ui
npm run test:perf
```

`--with-deps` installs the system libraries Chromium needs (on Linux, a bare `npx playwright install chromium` fails on `libasound.so.2`). On a machine where those libraries are managed already, plain `install chromium` is enough.

`npm run build` regenerates everything in order: the ranked decisions, the Evidence Atlas, the benchmark board, the tracker's threshold module, the assembled document and the search index. `npm run book` alone reassembles `index.html` from `src/` and rewrites the 22 legacy redirect stubs; `make audit` fails when the committed document, a generated block, a redirect stub or the search index is stale.

Install assets are generated, not drawn by hand: `npm run icons` renders every PNG icon, the maskable and monochrome variants and the iOS launch images from `favicon.svg` and `icons/mark.svg`; `npm run screenshots` captures the manifest screenshots from the built document. Both need Chromium.

`npm run site` stages and verifies the deployed artifact in `_site/`. It is the single authority for what ships: the root documents, the asset directories, and one redirect stub per route in `scripts/site-map.mjs`. It fails when a local asset, a manifest icon or screenshot, a precached file or a legacy stub is missing, so a new route cannot be forgotten by a hand-maintained copy list. CI runs it on every pull request. `npm run test:node` covers the deploy and threshold pipeline with `node:test`; unlike the Playwright suites it needs no browser or system libraries.

Code and CSS are formatted with Prettier (`.prettierrc.json`): `npm run format` rewrites, `npm run format:check` gates CI. Content pages under `src/`, the generated documents, and the Markdown docs are listed in `.prettierignore` so the assembler and the prose own their whitespace. `npm run css:dead` reports class rules that no page or script uses; review any candidate by hand before removing it.

Do not hand-edit `index.html`, the redirect stubs, `js/data/search-index.json` or `js/data/thresholds.js`. Edit the source page under `src/` and run `npm run book` (or `npm run build`).

The benchmark board has one source of truth: edit `scripts/data/benchmarks.json`, then run `npm run benchmarks && npm run book`. Keep exactly eight markers and one HTTPS guideline source per marker; the page must stay input-free. The same file carries the numeric bands the tracker uses for its status pill: `npm run benchmarks` writes `js/data/thresholds.js`, and `make audit` fails if the two ever disagree. A clinical threshold is therefore a one-file edit, not two.

The claim ledger is the source of truth for both ranked surfaces: edit `scripts/data/claims.json`, then run `npm run decisions`, `npm run atlas` and `npm run book`. `make audit` compares the whole rendered block byte for byte, so a forgotten rebuild cannot ship.

Search covers every section: `Cmd/Ctrl+K`, `/`, or the header button. The index and the palette load on first use.

## Data and offline use

Result values stay in this browser. Health offers a health-only JSON download for core results and dated HbA1c entries, plus a full archive that may include private records from retired features such as finance. Clearing site data removes the browser’s copy.

After the first successful online cache install, the whole book — all 23 sections — and the results log work offline. Old URLs are served by small redirect stubs online; offline the worker maps the same paths to their section, so a bookmark still lands correctly. When a new version is ready, **Update app** appears in the header. Select it to apply the update and reload the current section. If you’re upgrading from a version without the button, close all app tabs and reopen once. Each host keeps its own browser records. On mobile, use the browser’s install or Add to Home Screen action where supported.

## Deployment

GitHub Pages publishes the site after the quality workflow passes. The deploy job runs `npm run site`, so add a file by declaring it in `scripts/publish.mjs` (`ROOT_FILES` or `ASSET_DIRS`), or add a route to `scripts/site-map.mjs` and rebuild. Cloudflare Workers can serve the same static assets. Keep asset URLs relative and keep `reference/` and `src/` local (`.assetsignore` excludes them). Use primary sources linked on the pages when reviewing health content.
