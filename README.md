# Macro Longevity

A local-first preventive-health app for Singapore. It works as a static website and as an installable web app on supported devices.

| Pillar | Sub-pillar pages |
| --- | --- |
| Overview | The five controllable pillars, the daily rhythm and synergy map, the **ranked decisions** (scored on effect, certainty, cost and ease, with an evidence grade and the reason for each rank), and what experimental hype to skip. |
| Nutrition | Daily meals and eating out, supermarket and label audits, supplements and timing. |
| Movement | Walking and cardio fitness, home strength and calisthenics, bone density and loading. |
| Sleep | Circadian and behavioural anchors, sleep-aid evidence, bedroom and travel/shift recovery. |
| Biomarkers | Lipids and ApoB, glucose and HbA1c, the private tracker and Singapore screening. |
| Protection | Illness and sick-day recovery, skin and UV, food and packaging safety. |

Give each topic one home based on the decision the reader needs to make. Use a direct link from related pages, and keep urgent actions easy to reach on mobile and offline.

## Run and verify

Run `make run` and open `http://127.0.0.1:8081/`. For a different port, run `make run PORT=8090`. `make serve` is an alias. The deployed app uses HTML, shared CSS, and native ES modules. It requires no build step or runtime packages.

For development, use Node.js 22 or newer.

```sh
npm ci
npx playwright install chromium
npm run sync-chrome
make audit
npm run test:quick
npm run test:visual
npm run test:ui
npm run test:perf
```

Navigation, sub-navigation, the chapter sheet and the pager are generated from `scripts/site-map.mjs` by `npm run sync-chrome`. Edit the site map and re-run it instead of hand-editing the marked `@chrome:` blocks; the command is idempotent.

The claim ledger is the source of truth for both surfaces: edit `scripts/data/claims.json`, then run `npm run decisions` (Overview shortlist) and `npm run atlas` (Evidence Atlas). Run `npm run search-index` after adding or renaming a heading. `make audit` fails when any generated block is stale, so a forgotten rebuild cannot ship.

Search is available on every page: `Cmd/Ctrl+K`, `/`, or the header button. The index and the palette load on first use.

## Data and offline use

Result values stay in this browser. Health offers a health-only JSON download for core results and dated HbA1c entries, plus a full archive that may include private records from retired features such as finance. Clearing site data removes the browser’s copy.

After the first successful online cache install, all 22 pages, including the Evidence Atlas, and the results log work offline. When a new version is ready, **Update app** appears in the header. Select it to apply the update and reload the current page. If you’re upgrading from a version without the button, close all app tabs and reopen once. Each host keeps its own browser records. On mobile, use the browser’s install or Add to Home Screen action where supported.

## Deployment

GitHub Pages publishes the site after the quality workflow passes. Cloudflare Workers can serve the same static assets. Keep asset URLs relative and keep `reference/` local. Use primary sources linked on the pages when reviewing health content.
