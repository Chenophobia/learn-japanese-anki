# LJA-6 design

## Found
Study.tsx owns `revealed` state and a single keydown listener; StudyCard.tsx is a pure
flip presentational component; reveal is reached three ways today (Space, "Show answer"
button) and must gain a fourth (tap the card). `src/shared/cards.ts` has no discriminant
tying `UnitKind` to its front/back member — consumers already cast by `kind`. Seed data
shows kanji's `example_word` as `"日本 (にほん — Japan)"` and grammar's `example` as
`"…ます。(English here.)"` — the text before the first `(` is the Japanese-only text the
ticket wants. There is no localStorage anywhere yet; the only persisted client prefs
(theme) use a plain cookie read server-side for SSR paint — audio autoplay has no SSR
concern, so localStorage is the simpler fit. `static/` is Vite's `publicDir`, copied
verbatim into `build/client/`, which is exactly `clientDir` the server already serves
from — so audio files/manifest under `static/audio/` reach `/audio/*` through the
existing static path with zero Dockerfile/deploy changes. `static.ts`'s `readAsset` has
no Range support; missing assets fall through to the SPA shell, which is wrong for audio.

## Shapes considered
- Audio dir as a new top-level `audio/` served via a new `AppConfig.audioDir` + new env
  var: rejected — needs a Dockerfile COPY line (forbidden) to reach production.
- Reveal-triggered autoplay as a `useEffect` on `[revealed, cardId]`: rejected — toggling
  the autoplay setting while already revealed would risk replaying; an imperative
  `reveal()` called from all three trigger sites (tap, button, Space) is simpler and exact.
- One `<PlaySoundButton>`/`<ReadingLine>`/`<AutoPlayToggle>` set of small presentational
  components under `src/client/components/`, and a non-React singleton `HTMLAudioElement`
  module under `src/client/audio/`, so Study and the future Practice page share one
  audio element, one manifest fetch, and one autoplay preference without copy-paste.

## Files expected to touch
- `src/shared/card-audio.ts` (+test): `recordingText`, `AudioManifest`, `recordingUrl`.
- `src/server/http/static.ts`, `app.ts` (+tests): `.m4a` MIME, Range→206, immutable cache
  for audio files by extension, 404 (not SPA fallback) for a missing `/audio/*` path.
- `static/audio/manifest.json`: ships `{"voice":"","recordings":{}}`.
- `src/client/audio/{manifest,player,useCardAudio,autoplay-preference}.ts`.
- `src/client/components/{PlaySoundButton,AutoPlayToggle,VoiceCredit,ReadingLine}.tsx`.
- `src/client/pages/Study.tsx`, `components/StudyCard.tsx`: tap-to-flip, R key, credit
  line, toggle near counts.
- `tools/verify/flows/card-audio.mjs`, `docs/react-rebuild/feature-inventory.md`.

## Risks
- "Beside the reading text" has no literal reading field for grammar backs; placing the
  button beside each kind's reading-equivalent line (romaji/reading/reading, meaning for
  grammar) is a judgment call, called out in the report.
- The verify flow needs fixture audio under `build/client/audio/`, not the real
  (committed, empty) `static/audio/`; it writes/removes them around the build output.
- Flip rotation duration and reduced-motion for the flip itself are a pre-existing gap
  (only the slide respects it); left unchanged, out of this ticket's scope.
