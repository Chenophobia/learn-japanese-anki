# LJA-5 build report: stats page

## What changed

- `GET /api/stats` (src/server/http/app.ts): `{ stats, chapters }` from the already-tested
  `userStats`/`chapterProgress`, `no-store` like the other data endpoints. Exported `Stats` from
  `src/server/stats.ts` for the client to type against.
- `src/shared/heatmap.ts`: added `heatmapCells` (day→{count, level, column, row, isToday}, shaded
  in quarters of the busiest day) and `monthByColumn`, both pure and unit-tested.
- `src/client/pages/Stats.tsx`: the real page — two large tiles (streak, retention) and five small
  ones, the 53×7 heatmap (Mon/Wed/Fri rows, non-overlapping month labels, Less/More legend, today
  ringed, sr-only summary, scrolls and opens scrolled to today), and "By chapter" (tri-bar per
  chapter/unit, started chapters open showing only started units, others say "No cards started in
  this chapter yet.").
- Extracted `DisclosureChevron` (used by Map and Stats) and `useAuthedJson` (the
  fetch/401-redirect/revalidate hook Map and Stats share) to kill duplication `jscpd` flagged.
- `tools/verify/flows/stats.mjs`: covers done-check steps 1-4, including a 375px pass via
  `Emulation.setDeviceMetricsOverride`.
- Tests: `test/shared/heatmap.test.ts` (new `heatmapCells`/`monthByColumn` cases),
  `test/server/http/app.test.ts` (`GET /api/stats`, isolated db like the study tests, not the
  shared one the map test uses — it already held a same-named fixture chapter).

## Proof

- `npm run gates` — green (typecheck, biome, no-comments, knip, jscpd, `node --test`, 224 tests).
- `npm run build` — clean Vite build.
- Manual smoke test: real server + curl — anonymous `/stats` redirects to `/login?next=%2Fstats`;
  signed-in `GET /api/stats` returns 200, `cache-control: no-store`, and all 11 seeded chapters.
- Standalone script run of `heatmapCells`/`monthByColumn` against the real `userStats` output to
  confirm the shapes line up before writing the component.

## Gate failures resolved

- `biome`: import sort, two `noArrayIndexKey` findings (fixed with content-derived keys: the
  column's first cell's date, and the legend swatch's own class name) and formatting — ran
  `biome check --write` / `biome format --write`.
- `jscpd`: `Stats.tsx`'s chevron and page-load boilerplate duplicated `Map.tsx`'s — extracted
  `DisclosureChevron` and `useAuthedJson` and switched both pages to them.
- One failing `GET /api/stats` test: it used the file's shared top-level `db`/`before()`, which by
  then already held the `GET /api/map` test's "Ch1" chapter, so `chapters.length` was 2, not 1.
  Switched to the same per-test isolated server (`beforeEach`/`afterEach`) the `GET /api/study`
  block already uses.

## Not verified

- The browser flow itself (`tools/verify/drive.mjs stats` / `all`): headless Chrome cannot start
  in this sandbox. The orchestrator runs it and saves output to
  `.verify-evidence/orchestrator-drive.txt`.
- Exact visual spacing/overlap of month labels only has the unit-tested guarantee
  (`monthLabelColumns`) plus the flow's structural check; no pixel-level screenshot diff.
