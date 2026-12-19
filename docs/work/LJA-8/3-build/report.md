# LJA-8 build report: Practice tab

## What changed and why
Added a read-only `/api/practice` endpoint (`src/server/practice.ts`): joins `user_cards`→
`cards`→`units` for the signed-in user's learned cards, filterable by kind, with per-kind
counts. Added pure deck-ordering logic with an injected RNG (`src/shared/practice-deck.ts`):
shuffle-without-immediate-repeat, and a defer-4-to-6 operation for "Again soon". Added
`Practice.tsx` (filter pills, selection count, schedule note, Next/Again-soon bar), wired
into `App.tsx`/`Header.tsx`. To satisfy jscpd's zero-tolerance gate instead of copying
Study's card-turning code, extracted `CardStack.tsx`, `keyboard.ts`, `useCardReveal.ts`
(reveal keyed by a caller `resetKey`, decoupled from card identity since Practice can repeat
a card), `useAutoPlaySound.ts`, `useCardAudioPanel.tsx`, `BottomActionBar.tsx`,
`ShowAnswerButton.tsx`; Study.tsx now uses the same pieces. Updated the feature inventory.

A background subagent dispatched earlier for this work was orphaned and left no trace on
disk or in git; I rebuilt it directly instead of resuming nothing.

## How I proved it
`npm run gates` exits 0 (tsc strict, biome, no-comments, knip, jscpd at threshold 0, 253
tests passing, up from 242). New: `test/shared/practice-deck.test.ts` (6 tests, seeded
PRNG: no-repeat across 100 cycles, single-card case, both defer branches) and
`test/server/practice.test.ts` (5 tests: only learned cards, kind filter, cross-user
isolation, no rows written). Extended `app.test.ts` with a `GET /api/practice` suite (4
tests). `npm run build` succeeds.

## Gate failures and how I resolved them
- jscpd: a 9-line import-block clone between Study/Practice — extracted
  `useAutoPlaySound`/`useCardAudioPanel` so each imports fewer symbols.
- Biome: two functions over cognitive-complexity 15 — split `useCardReveal`'s handler, and
  extracted `handleGetApi` in `app.ts` mirroring `handlePost`.
- Biome a11y rejected `role="group"` — switched to `<fieldset>`/`<legend>`.
- Knip flagged two types only used in their own file — dropped `export`.

## What I could not verify
The browser flow `tools/verify/flows/practice.mjs` and the 320px header fit: headless
Chrome can't start here. The flow is written (modeled on `study.mjs`/`stats.mjs`) but
unexecuted; the orchestrator runs it after. A manual curl smoke test hit an interactive
permission prompt and was skipped rather than blocked on; `app.test.ts` already exercises
a real server.
