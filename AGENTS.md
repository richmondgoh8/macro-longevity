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
- Phase 1 is the landing page only: the two-column "Signal Report" data poster with a split hero, evidence ribbon, three horizons and seven non-interactive pillar rows. Pillar rows stay non-interactive until their phase adds real pillar pages; do not add placeholder routes, dead anchors or "coming soon" controls.
- `DESIGN.md` frontmatter is the normative design-token layer (Impeccable/Stitch format). `.impeccable/design.json` is the schemaVersion 2 sidecar and does not duplicate primitives; `styles/tokens.css` mirrors the tokens for CSS. Edit them together and let `node scripts/check.mjs` prove parity. Keep raw colors and font declarations in `tokens.css`; `app.css` and `app.js` use custom properties only. Newsreader sets display/titles/values; Public Sans sets body/labels; labels never drop below 0.75rem and focus copy never below 0.875rem.
- All local asset and navigation URLs are relative so the site works at a domain root or under a project path. External `https://` links are allowed only for numbered source citations and icon credit in the footer; every other URL stays relative and must exist. Every page has one `<main>`, one `<h1>`, a logical heading order, a skip link and local font/script/style assets.
- Preserve the landing density contract: at `1280×720`, three horizon headers and seven pillar rows fit without scrolling; at `390px`, rows stack without horizontal overflow. Keep standalone controls at 44px, visible focus, AA contrast in both themes and reduced-motion handling. Adding a pillar adds a row; do not hardcode the pillar count in copy. The stat ribbon and rows use sourced anchors (`7–8 h` sleep reference, `5–7k` steps, `≥25 g` fibre); biomarker bands stay schematic, not to scale, with no numeric thresholds.
- Keep `manifest.json` truthful: include shortcuts, screenshots or routes only when they exist. `sw.js` precaches exactly the files that exist in the current phase; bump `VERSION` whenever a precached asset changes.
- Keep `reference/` ignored; it is local research input and is never deployed.
