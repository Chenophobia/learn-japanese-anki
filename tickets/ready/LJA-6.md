# Tap a card to see and hear how it is read (recorded voice)

## Goal
While studying, tapping the flashcard turns it over, shows how it is read and what it means, and plays a recorded Japanese voice saying the reading.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/study` with a card showing:
1. Clicking or tapping the card itself turns it over, exactly as "Show answer" and Space already do. Those two keep working.
2. The turned card shows the reading and the definition for every kind of card: kana shows the romaji; kanji shows the readings and the meaning; vocabulary shows the reading in kana and the meaning; grammar shows the meaning and the example sentence.
3. The moment the card is turned (by click, button or Space), the recording for that card plays once. What each recording says:
   - kana: the character;
   - kanji: each reading in turn with a short pause (for "にち / ひ", "にち" then "ひ");
   - vocabulary: the reading in kana;
   - grammar: the Japanese part of the example sentence, without the English in brackets.
4. The turned card has a "Play sound" button with a speaker icon and an accessible name. Clicking it plays the recording again from the start. Clicking the turned card anywhere else also plays it again. Neither rates the card or turns it back.
5. A "Sound on/off" switch on the study page stops the automatic playing when off. The choice survives a reload. The "Play sound" button still works when it is off.
6. Moving to the next card, or leaving the page, stops any sound still playing.
7. A card with no recording, or a recording that fails to load, breaks nothing: the card turns, the text shows, the "Play sound" button is hidden, and the browser's own speech is never used as a stand-in.
8. Recordings are ordinary files served by the app to signed-in and signed-out browsers alike, cacheable for a long time, with the right content type, and they play in Safari on iPhone, Chrome and Firefox.
9. A command, `npm run audio` (already in `package.json`, running `scripts/audio.ts`), makes the recordings: it reads every card in the seed data, asks a VOICEVOX engine (address from `VOICEVOX_URL`, default `http://127.0.0.1:50021`; voice from `VOICEVOX_SPEAKER`, default `2`) for each distinct text, compresses the result, and writes the files plus one list the app uses to find a card's recording. Run again, it only makes what is missing or whose text changed, and removes recordings no card uses. With no engine reachable it stops with a clear message and changes nothing.
10. The app shows the credit line "Voice: VOICEVOX" with the voice's name, as VOICEVOX's terms ask, somewhere visible but out of the way.
11. Rating, the queue counts, the slide animation and reduced-motion behaviour are unchanged.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for the pure function that turns a card into the text to record, covering all four kinds and a kanji with two readings.
- Tests for the generator against a fake engine started inside the test: it writes one file per distinct text and the list, skips what exists, removes what is unused, and fails cleanly when the engine is down.
- A test that the server serves a recording with the right headers and answers 404 for one that is missing.
- A new flow `tools/verify/flows/card-audio.mjs`, passing in `node tools/verify/drive.mjs all`, using a handful of small recordings made for the test (not the real voice): it checks steps 1, 3, 4, 5 and 7 by watching which audio the page plays. Screenshots of a turned card of each kind it reaches.
- The report says plainly that nobody heard the real voice and that the real recordings have not been made yet.

## Known
- The person tried the idea of the browser's built-in speech and rejected it as poor. Recorded audio from VOICEVOX, made once on the Mac mini, is the decision.
- The real recordings are made after this ticket, by a person's session running `npm run audio` on the Mac mini with a real engine, and are then committed. This ticket delivers the player, the generator and the tests. Do not commit real voice recordings, and do not try to reach a VOICEVOX engine while building.
- The engine's API: `POST /audio_query?text=…&speaker=N` returns a JSON query; `POST /synthesis?speaker=N` with that JSON as the body returns a WAV file.
- WAV is too big to keep for well over a thousand cards. Compress to something every browser above plays (MP3 or AAC in `.m4a`), using `ffmpeg` if it is installed and macOS's built-in `afconvert` otherwise. Aim for a few kilobytes per word.
- Name files by their text, not by card id, so that two cards with the same reading share one recording and a re-seed does not break the link.
- The Docker image is built from the repository, so recordings that are committed alongside the other static files reach the live app without any change to deployment.
- Browsers only allow sound after a user gesture. A click, a button press and a key press all count.
- The parity list in `docs/react-rebuild/feature-inventory.md` describes the study page as it is now. Add this feature to it.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not change the `scripts` section of `package.json`; the `audio` entry is already there and the orchestrator blocks any ticket that edits it.
- Do not touch `deploy/` or the Dockerfile's runtime layout.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
