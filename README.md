# Letter Rush

A word-search game that trains you to get faster at finding words on a letter grid. Swipe touching letters (or type, on a computer) before the clock runs out, then see what you missed and practise it.

It runs entirely in the browser. There is no server and no account, and your progress stays on your device.

## How it trains you

- **Rush**: a full board against the clock. A 3-letter word scores 1 and each extra letter adds 1, or set the points, board size, clock and shortest word to match the rules you play by. Changing the points rescores past rushes that were recorded.
- **The words left**: when a round ends, the same board stays up with no clock and a count of the words of four letters or more that you missed. Find them all if you can. Missed three-letter words are still taken, but aren't counted or hinted at. Every five seconds (or up to 30, in Settings) you get a hint for one of them: its first letter, then half the word, then all of it.
- **Review**: every word that was on the board, most useful misses first. Tap one to see its route, or replay the board. It also points out near misses, such as "You found PLATE but not PLATES or PETAL".
- **Coaching**: the two or three things that cost you most in that rush, with the drill for each: words you didn't stretch or flip, an ending you kept missing, a part of the board you left alone, a long gap without a word.
- **Drills**
  - **Core 1,000**: the words worth most across thousands of boards, which hold about 39% of the points on an average one. A word is learned once you've found it the last two times it came up.
  - **Flips**: a minute of 3- and 4-letter sets, each to be turned into every word it makes (TEA, EAT, ATE).
  - **Connections**: stretch one word into its relatives (endings, letters in front, rearrangements).
  - **Short hops**: 3- and 4-letter words, quickly.
  - **Long haul**: hidden words of six letters or more.
  - **Return trip**: words you missed, on new boards, until you've found each three times running.
- **Progress**: points found, words a minute, word length, and the kinds of word you find least.
- **Where your points go**: why you miss points, from five rushes on. Longer versions of words you found, the same letters in another order, words you knew but didn't spot in time (you found them afterwards), and words you had to be given. Habits compares your last 15 rushes with the 15 before.
- **Blind spots**: every rush is recorded, so Progress can show the directions, turns, starting places, parts of the board and letter pairs you overlook. Each is compared with what you'd be expected to find given a word's length and how common it is, and only differences too big to be luck are called out. That takes about 25 rushes for directions and 50 or more for letter pairs.

Percentages count only common and familiar words. Rare ones score but are never held against you.

## What counts as a word

Any word in a public list of about 241,000 (3 to 12 letters) scores. You're only asked for the 58,000 or so that a second public list, which grades words by how common they are, puts in its everyday and familiar levels. If you don't think one of those is a word, press "Not a word to me" and you won't be asked for it again. Settings lists the words you've dropped.

## Run it

```
npm install
npm run dev      # development, also reachable from a phone on the same network
npm test         # engine tests
npm run build    # static site in dist/
npm run e2e      # plays the built game in a browser (needs Playwright)
```

Every push to `main` is tested, built and published to GitHub Pages at <https://alxyang.github.io/letter-rush/> (`.github/workflows/pages.yml`). `dist/` also works on any other static host, in any folder. On an iPhone, open the site in Safari and use Share, then Add to Home Screen.

`npm run words` rebuilds `public/words.txt` from the open word lists credited in `THIRD_PARTY.md`. `npm run core` rebuilds the Core 1,000.
