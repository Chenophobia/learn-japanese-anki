# Practice tab: go over learned cards again without end

Depends on: LJA-6

## Goal
A new Practice tab lets the user go over every card they have already learned, as many times as they like, without changing their study schedule.

## Done-check (must be able to pass or fail)
On the running app, signed in:
1. The header shows Map, Study, Practice and Stats. Practice opens `/practice`, with the page title "Practice", and is marked as the current page there.
2. `/practice` shows one card the user has already been introduced to in Study (it has been rated at least once). It never shows a card the user has not met.
3. The card behaves as it does on Study after LJA-6: click, "Show answer" or Space turns it; the reading and the definition show; the reading is spoken; "Play sound" and the sound switch work and share the same on/off choice.
4. After the card is turned, a "Next" button (and Space or Enter) brings another card. There are no rating buttons.
5. It never ends. Every learned card is shown once, in random order, before any card is shown a second time; then the order is shuffled again and it carries on. The same card never comes twice in a row unless it is the only one.
6. A row of filters, All, Kana, Kanji, Vocabulary and Grammar, limits practice to that kind. A kind with no learned cards is disabled. The page shows how many cards are in the current selection and how many have been practised in this visit.
7. Practising changes nothing in the schedule: after any number of practice cards, the "due" and "new" counts on Study and the Map, every number on Stats, and the rows in the `user_cards` and `review_logs` tables are exactly what they were.
8. A user who has learned no cards yet sees a short message saying so and a link to `/study`.
9. Signed out, `/practice` goes to the sign-in page like the other pages, and the data it loads answers 401. The data response is `Cache-Control: no-store`.

## Proof wanted
- `npm run gates` output, green.
- Tests on a seeded test database for the practice data: only introduced cards, the kind filter, another user's cards never appear, and no write to `user_cards` or `review_logs`.
- Unit tests for the ordering rule in step 5.
- A new flow `tools/verify/flows/practice.mjs`, passing in `node tools/verify/drive.mjs all`: a fresh user sees step 8; after that user rates a few cards in Study, Practice shows only those cards, goes round more than once, and the counts on Study and the table row counts are unchanged afterwards. Screenshots of the tab, a turned card, the filters and the empty state.

## Known
- "Learned" means the user has a schedule row for the card. Nothing else marks a card as met.
- Practice is deliberately outside the FSRS schedule. The user asked to "revisit and re-practise the things I was learning, infinitely".
- The look follows Study: same card, same spacing, same tokens in `app.css`.
- Add the Practice page to `docs/react-rebuild/feature-inventory.md`.

## Constraints
- No change to the database schema, the migration, or the seed data.
- No new dependency.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
