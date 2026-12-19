# LJA-8 build report: Practice tab

## What changed and why
First run: a read-only `/api/practice` endpoint joining `user_cards`→`cards`→`units` for
the signed-in user's learned cards, filterable by kind; pure deck-ordering logic with an
injected RNG in `practice-deck.ts` (shuffle-without-immediate-repeat, defer-4-to-6 for
"Again soon"); `Practice.tsx`, wired into `App.tsx`/`Header.tsx`. To satisfy jscpd's
zero-tolerance gate instead of copying Study's card-turning code, extracted
`CardStack.tsx`, `keyboard.ts`, `useCardReveal.ts`, `useAutoPlaySound.ts`,
`useCardAudioPanel.tsx`, `BottomActionBar.tsx`, `ShowAnswerButton.tsx`; Study.tsx now uses
the same pieces. A later hand-fix (`8e3efc2`) split slide state into one current and one
outgoing slide (`card-slides.ts`, tested) because the old code cancelled a recurring
card's clean-up timers, leaving it invisible, and widened the header's narrow breakpoint
to fit all four tabs at 320px.

## How I proved it
`npm run gates` exits 0 (tsc, biome, no-comments, knip, jscpd at 0, 285 tests: covers
`practice-deck.test.ts`, `practice.test.ts`, `app.test.ts`, `card-slides.test.ts`).
`npm run build` succeeds.

## Gate failures and how I resolved them (first run)
- jscpd: an import-block clone between Study/Practice — extracted
  `useAutoPlaySound`/`useCardAudioPanel` so each imports fewer symbols.
- Biome: cognitive-complexity 15 — split `useCardReveal`'s handler and extracted
  `handleGetApi` in `app.ts`; a11y rejected `role="group"` — used `<fieldset>`/`<legend>`.

## Session pickup (this run): confirmed, no changes
Checked every done-check line against the current code instead of re-deriving it:
`/api/practice`, `practice-deck.ts`, `Practice.tsx`, the filters, the empty state, the
shared Study hooks, and the feature-inventory entry all match. Practice calls neither
`useAuthedJson` nor `useRevalidate`, so a tab revisibility event can't reshuffle or
refetch it (done-check 11). Found nothing falling short.
Beyond rereading code, ran the real server on a scratch `DATA_DIR` outside `data/`: 401
`no-store` signed out; logged in; empty before any rating; rated a card, then it appears
with correct per-kind counts; `?kind=kanji` excludes it; three repeated GETs return
identically. Stopped the server and deleted the scratch DB after.

## What I could not verify
`practice.mjs`, the 320px header rendering, and keyboard/click interaction: headless
Chrome can't start here. The orchestrator runs `drive.mjs` and saves its output.
