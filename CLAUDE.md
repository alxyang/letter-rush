# Letter Rush

A browser word-search trainer: play a round, review the misses, drill them. Static site, no server. See `README.md` for what it does.

It is an original game. Keep it that way: its own name, art, sounds and boards, nothing copied from commercial word games.

## Commands

`npm run dev`, `npm test`, `npm run build` (typechecks too), then `npm run e2e` (plays `dist/`, so build first; `SHOTS=<folder>` saves screenshots).

Pushing to `main` publishes to GitHub Pages (`.github/workflows/pages.yml`), at https://alxyang.github.io/letter-rush/.

## Layout

- `src/engine/` no DOM, all tested
  - `words.ts` the dictionary and tiers (1 common, 2 familiar, 3 rare, 4 accepted but never suggested); `scripts/build-words.mjs` makes `public/words.txt`
  - `board.ts` tracing and solving; `generate.ts` random boards, boards with words planted, and boards packed with chosen words
  - `rounds.ts` what each mode plays; `review.ts` judging a round and writing it to the save
  - `words.ts` also holds the player's dropped words (`setDropped`): they score but are never asked for
  - `families.ts` related words and the patterns progress is counted by
  - `insights.ts` blind spots, worked out from the raw round logs each time (so new questions can be asked of old rounds). `tests/player.ts` makes players with known habits: check both that a real habit is caught and that a player without one isn't told they have one
  - `store.ts` the save (localStorage `letter-rush:v1`) and when missed words come back
- `src/ui/` Preact screens. A round is `Play`, then `CatchUp` (the words left, with hints), then `ReviewView`; both boards take words through `useWordEntry`. `BoardView.tsx` has the swiping: a swipe always starts a new word, taps continue one.

## Rules

- Saves already on people's devices must keep loading. Add fields with defaults in `parseSave`; don't rename any.
- Percentages count tiers 1 and 2 only. Replays and catching up are never recorded.
- Use relative URLs, so the build works from any folder.
- Every screen has to work on a phone (390 wide, a round fits without scrolling) and a computer (1440×900).
