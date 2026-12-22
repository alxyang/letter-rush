# Letter Rush

A word-search game that trains you to get faster at finding words on a letter grid. Swipe touching letters (or type, on a computer) before the clock runs out, then see what you missed and practise it.

It runs entirely in the browser. There is no server and no account, and your progress stays on your device.

## How it trains you

- **Rush**: a full board against the clock. Set the board size, clock, shortest word and points to match the rules you play by.
- **Review**: every word that was on the board, most useful misses first. Tap one to see its route, or replay the board. It also points out near misses, such as "You found PLATE but not PLATES or PETAL".
- **Drills**
  - **Connections**: stretch one word into its relatives (endings, letters in front, rearrangements).
  - **Short hops**: 3- and 4-letter words, quickly.
  - **Long haul**: hidden words of six letters or more.
  - **Return trip**: words you missed, on new boards, until you've found each three times running.
- **Progress**: points found, words a minute, word length, and the kinds of word you find least.

Percentages count only common and familiar words. Rare ones score but are never held against you.

## Run it

```
npm install
npm run dev      # development, also reachable from a phone on the same network
npm test         # engine tests
npm run build    # static site in dist/
npm run e2e      # plays the built game in a browser (needs Playwright)
```

`dist/` works on any static host, in any folder. On an iPhone, open the site in Safari and use Share, then Add to Home Screen.

`npm run words` rebuilds `public/words.txt` from the open word lists credited in `THIRD_PARTY.md`.
