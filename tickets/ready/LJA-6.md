# Tap a card to see and hear how it is read

## Goal
While studying, tapping the flashcard turns it over, shows how it is read and what it means, and says the reading out loud in Japanese.

## Done-check (must be able to pass or fail)
On the running app, signed in, on `/study` with a card showing:
1. Clicking or tapping the card itself turns it over, exactly as "Show answer" and Space already do. Those two keep working.
2. The turned card shows the reading and the definition for every kind of card: kana shows the romaji; kanji shows the readings and the meaning; vocabulary shows the reading in kana and the meaning; grammar shows the meaning and the example sentence.
3. The moment the card is turned (by click, button or Space), the browser speaks the reading once, in Japanese (`ja-JP`):
   - kana: the character;
   - kanji: each reading in turn (for "にち / ひ", "にち" then "ひ");
   - vocabulary: the reading in kana;
   - grammar: the Japanese part of the example sentence, without the English in brackets.
4. The turned card has a "Play sound" button with a speaker icon and an accessible name. Clicking it speaks the reading again. Clicking the turned card anywhere else also speaks it again. Neither rates the card or turns it back.
5. A "Sound on/off" switch on the study page stops the automatic speech when off. The choice survives a reload. The "Play sound" button still works when it is off.
6. Moving to the next card, or leaving the page, stops any speech still playing.
7. In a browser with no speech support or no Japanese voice, nothing breaks: the card turns, the text shows, and the "Play sound" button is hidden.
8. Rating, the queue counts, the slide animation and reduced-motion behaviour are unchanged.

## Proof wanted
- `npm run gates` output, green.
- Unit tests for the pure function that turns a card into the text to speak, covering all four kinds and a kanji with two readings.
- A new flow `tools/verify/flows/card-audio.mjs`, passing in `node tools/verify/drive.mjs all`, that replaces `window.speechSynthesis` with a recorder before the app loads and checks steps 1, 3, 4, 5 and 7 by what was asked to be spoken and in which language. Screenshots of a turned card of each kind it reaches.
- The report says plainly that real sound was not heard by anyone, only that the browser was asked to speak.

## Known
- Sound comes from the browser's own speech (the Web Speech API), not from audio files. This was chosen so that no card data, no database change and no network call is needed. Recorded audio files may replace it later, so keep "what to say for this card" separate from "how it is played".
- Browsers only allow speech after a user gesture. A click, a button press and a key press all count.
- Voices load late in some browsers; the list can be empty on first read.
- The parity list in `docs/react-rebuild/feature-inventory.md` describes the study page as it is now. Add this feature to it.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
