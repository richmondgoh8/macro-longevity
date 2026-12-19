# Macro Longevity

A calm, dependency-free Singapore reference for the daily habits and health markers that shape healthspan. Phase 1 ships only the landing page and its minimal PWA and token foundation.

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
- contrast pairs for every text/surface combination used
- single `main`/`h1`, heading structure, relative links and local targets
- manifest fields, icon dimensions and PNG files
- the exact service-worker precache list and its files
- breakpoint, reduced-motion and 44px target rules in CSS

## Structure

```text
Makefile                make run / make serve (default 8081)
index.html              Landing page (Phase 1 only)
manifest.json           Minimal install manifest
sw.js                   Versioned Phase 1 shell precache
styles/tokens.css       CSS custom properties + @font-face
styles/app.css          Layout and components only; no raw colors
js/app.js               Theme init/toggle + service-worker registration
assets/fonts/           Self-hosted Archivo and IBM Plex Mono + OFL texts
assets/icons/           Generated monogram PWA icons
scripts/check.mjs       Zero-dependency static gate
DESIGN.md               Normative design tokens (YAML frontmatter) + rules
.impeccable/design.json Impeccable schemaVersion 2 sidecar (metadata only)
```

There is no build step and no runtime or committed npm dependency. Future pillar pages live in sibling directories such as `sleep/index.html` and link back with relative URLs.

## Design tokens

`DESIGN.md` frontmatter is the normative token layer in Impeccable/Stitch format. `.impeccable/design.json` is the schemaVersion 2 sidecar for color metadata, motion, breakpoints, component previews and narrative. `styles/tokens.css` mirrors the tokens as CSS custom properties; colors use `light-dark()` so both themes share one declaration.

When a token changes, update all three files and run `node scripts/check.mjs`. The sidecar was written to the published schema by hand because the Impeccable CLI is not installed in this workspace; refresh it with `impeccable document` when that tool is available.

## Theme and PWA

- The page follows `prefers-color-scheme` until the reader uses the header toggle. An explicit choice is stored in `localStorage` under `ml-theme`.
- `js/app.js` is loaded in `<head>` so an explicit theme applies before first paint, and `meta[name="theme-color"]` is read from the computed canvas token.
- `sw.js` precaches only the Phase 1 files, serves navigations network-first with the cached index as fallback, and serves precached assets cache-first.
- **Bump `VERSION` in `sw.js` whenever any precached file changes.** `scripts/check.mjs` fails if the precache list drifts from the files that exist.
