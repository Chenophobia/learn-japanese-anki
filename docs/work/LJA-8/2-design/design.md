# LJA-8 design: Practice tab

## What I found
Study.tsx owns card turning, slide transitions, keyboard guards, and audio
(`useCardAudio`, `autoplay-preference.ts`, shared via `localStorage`). `/api/study`,
`/api/map`, `/api/stats` are plain handlers in `app.ts`: `requireUser` → query →
`sendJson` (always `no-store`). "Learned" = has a row in `user_cards`; it joins
`cards`/`units` for `unitKind`. Routing is a hand-rolled `pathname`-only store
(`router.ts`); query strings aren't tracked, so a page owns its own `?kind=` via
`history.replaceState` + reading `location.search` on mount.

## Shapes considered
- Copy Study's card/keyboard code into Practice.tsx — rejected: jscpd runs at
  threshold 0 and the ticket forbids it.
- One shared hook that also handles rating — rejected: Study's digit-key rating
  and Practice's Next/Again-soon (Space/Enter) differ enough to add branching for
  no reuse gain.
- **Chosen**: extract slide transitions (`CardStack.tsx`), keyboard predicates
  (`keyboard.ts`), and a `useCardReveal(resetKey, {active, play, onAfterReveal})`
  hook into `src/client/components/`/`src/client/shell/`. Study keeps its
  rating-key handler; Practice's `onAfterReveal` wires Space/Enter to "Next". Deck
  ordering (shuffle, no-repeat, "again soon" defer) is pure logic with an injected
  RNG in `src/shared/practice-deck.ts`, testable without flakiness.

## Files expected to touch
`src/shared/practice-deck.ts`, `src/server/practice.ts`, `src/server/http/app.ts`
(new GET), `src/client/components/CardStack.tsx`+`keyboard.ts` (extracted),
`src/client/pages/Study.tsx` (slimmed), `src/client/pages/Practice.tsx` (new),
`App.tsx`/`Header.tsx`, `docs/react-rebuild/feature-inventory.md`, tests under
`test/shared/`, `test/server/`, `test/server/http/`, `tools/verify/flows/practice.mjs`.

## Risks
- jscpd is zero-tolerance; the extraction must be real, not partial.
- 320px header fit and the browser flow can't be verified in this sandbox (no
  headless Chrome); the orchestrator runs `drive.mjs` after and saves screenshots.
- The no-immediate-repeat and "4-6 cards" rules only hold if the RNG is injected
  everywhere tests need determinism; `Math.random()` stays at the call site in
  Practice.tsx.
