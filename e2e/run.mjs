// Plays the built game in a real browser, phone-sized (swiping) and computer-sized (typing).
// Run `npm run build` first. SHOTS=<folder> also saves screenshots.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { preview } from 'vite';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' });
const url = 'http://localhost:4179/';
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const { defaultBrowserType: _, ...iphone } = devices['iPhone 14'];

async function run(name, options, phone) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = async (n, fullPage = false) => shots && page.screenshot({ path: `${shots}/${name}-${n}.png`, fullPage });
  const button = (n) => page.getByRole('button', { name: n });
  const noSideways = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: page is wider than the screen`);

  /** Finds words on the visible board without help from the app: a plain search over a few hundred common words. */
  const wordsOnBoard = async () => {
    const label = await page.locator('.board').getAttribute('aria-label');
    const tiles = label.replace('Board: ', '').split(' ');
    const size = Math.sqrt(tiles.length);
    const text = await page.evaluate(() => fetch('./words.txt').then((r) => r.text()));
    let prev = '';
    const words = [];
    for (const m of text.matchAll(/([A-Z])([a-z]*)([1-4]?)/g)) {
      prev = prev.slice(0, m[1].charCodeAt(0) - 65) + m[2];
      if (m[3] === '1' || m[3] === '2') words.push(prev);
    }
    const near = (a, b) => a !== b && Math.abs((a % size) - (b % size)) < 2 && Math.abs(Math.floor(a / size) - Math.floor(b / size)) < 2;
    const walk = (w, path) => {
      const s = path.map((i) => tiles[i]).join('');
      if (s === w) return path;
      if (!w.startsWith(s)) return null;
      for (let i = 0; i < tiles.length; i++) {
        if (path.includes(i) || (path.length && !near(path.at(-1), i))) continue;
        const r = walk(w, [...path, i]);
        if (r) return r;
      }
      return null;
    };
    return words.map((w) => ({ word: w, path: walk(w, []) })).filter((x) => x.path);
  };
  const centre = async (i) => {
    const b = await page.locator('.board').boundingBox();
    const size = Math.sqrt(await page.locator('.board .letters b').count());
    return [b.x + ((i % size) + 0.5) * (b.width / size), b.y + (Math.floor(i / size) + 0.5) * (b.height / size)];
  };
  const swipe = async (path, hold) => {
    await page.mouse.move(...(await centre(path[0])));
    await page.mouse.down();
    for (const c of path.slice(1)) await page.mouse.move(...(await centre(c)), { steps: 4 });
    if (hold) await hold();
    await page.mouse.up();
  };
  const enter = async (w) => (phone ? swipe(w.path) : (await page.keyboard.type(w.word), page.keyboard.press('Enter')));

  // Home
  await page.goto(url);
  await button(/Start a rush/).waitFor();
  await page.waitForTimeout(900);
  await noSideways();
  await shot('home', true);
  assert.ok(await button(/Return trip/).isDisabled(), 'nothing to come back yet');

  // A rush
  await button(/Start a rush/).click();
  assert.equal((await page.locator('.board .letters').innerText()).trim(), '', 'letters are hidden until Go');
  await shot('ready');
  await button('Go').click();
  const words = (await wordsOnBoard()).sort((a, b) => b.word.length - a.word.length);
  const short = words.filter((w) => w.word.length === 3);
  await enter(words[0]);
  await page.getByText(`${words[0].word.toUpperCase()} +`).waitFor();
  await enter(words[0]);
  await page.getByText('already found').waitFor();
  await enter(short[0]);
  await page.getByText(`${short[0].word.toUpperCase()} +1`).waitFor();
  assert.equal(await page.locator('.found li').count(), 2);
  if (phone) {
    // Letter by letter, tapping the last one again to finish.
    await page.waitForTimeout(800);
    const tapped = short.find((w) => w !== short[0]);
    for (const c of [...tapped.path, tapped.path.at(-1)]) await page.touchscreen.tap(...(await centre(c)));
    await page.getByText(`${tapped.word.toUpperCase()} +1`).waitFor();
  } else {
    await page.keyboard.type('zzzz');
    await page.keyboard.press('Enter');
    await page.getByText(/ZZZZ: not/).waitFor();
  }
  await page.waitForTimeout(800);
  await swipe(words[1].path, () => shot('playing'));
  await noSideways();

  if (phone) {
    // A swipe right after a word, starting beside where that one ended, is a new word.
    const size = 4;
    const beside = (a, b) => a !== b && Math.abs((a % size) - (b % size)) < 2 && Math.abs(Math.floor(a / size) - Math.floor(b / size)) < 2;
    const fresh = words.filter((w) => w.word.length === 4);
    const pair = fresh.flatMap((a) => fresh.filter((b) => a !== b && beside(a.path.at(-1), b.path[0])).map((b) => [a, b]))[0];
    if (pair) {
      await swipe(pair[0].path);
      await swipe(pair[1].path);
      await page.getByText(new RegExp(`^${pair[1].word.toUpperCase()}( \\+|: already)`)).waitFor();
    }
  }

  // Pausing hides the board and stops the clock.
  await button('Pause').click();
  assert.equal((await page.locator('.board .letters').innerText()).trim(), '');
  const stopped = await page.locator('time').innerText();
  await page.waitForTimeout(1300);
  assert.equal(await page.locator('time').innerText(), stopped);
  await button('Carry on').click();
  await button('I’m done').click();

  // The words left: a hint every five seconds, each giving more of the word away.
  await page.getByRole('heading', { name: 'Round over' }).waitFor();
  await shot('round-over');
  await button('Find the rest').click();
  const left = async () => Number(await page.locator('.left b').innerText());
  const shown = async () => (await page.locator('.now .slots').innerText()).replace(/\s/g, '').toLowerCase();
  const total = await left();
  assert.ok(total > 10, 'plenty left to find');
  // Three-letter words are taken, but not counted.
  const small = await page.evaluate(() => [...document.querySelectorAll('.lengths li')].map((l) => l.innerText));
  assert.ok(small.length && small.every((l) => !l.startsWith('3')), 'no threes in the count');
  const three = short[2];
  await enter(three);
  await page.getByText(`${three.word.toUpperCase()}, a bonus`).waitFor();
  assert.equal(await left(), total);
  assert.equal(await page.locator('.now .slots').count(), 0, 'no hint straight away');
  await page.locator('.now .slots').waitFor();
  const first = await shown();
  assert.ok(first.length === 1 || first === 'qu');
  await page.waitForFunction((n) => document.querySelector('.now .slots')?.innerText.replace(/\s/g, '').length > n, first.length);
  await shot('catch-up');
  await button('Hint now').click();
  const given = await shown();
  assert.equal(given.length, await page.locator('.now .slots i').count(), 'the third hint is the whole word');
  assert.ok(given.startsWith(first));
  await enter({ word: given, path: (await wordsOnBoard()).find((w) => w.word === given).path });
  await page.getByText(`${given.toUpperCase()}, ${total - 1} left`).waitFor();
  // Dropping a word takes it off the list for good.
  for (let i = 0; i < 3; i++) await button('Hint now').click();
  await page.waitForTimeout(800);
  const unwanted = await shown();
  await button('Not a word to me').click();
  assert.equal(await left(), total - 2);
  await noSideways();
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), `${name}: catching up fits without scrolling`);
  if (phone) await button('Review').click();
  else {
    // Every last one: the review opens by itself.
    for (const w of words) {
      if (w.word === unwanted) continue;
      await page.keyboard.type(w.word);
      await page.keyboard.press('Enter');
    }
    await page.getByText('every word you’d missed').waitFor().catch(() => page.getByText(/Then you caught/).waitFor());
  }

  // Review
  await page.getByRole('heading', { name: 'Rush review' }).waitFor();
  await page.waitForTimeout(900);
  await noSideways();
  await shot('review', true);
  await page.locator('.list button').nth(3).click();
  const chosen = (await page.locator('.list button').nth(3).innerText()).split(/\s/)[0];
  assert.equal((await page.locator('.shown b').innerText()).toLowerCase(), chosen);
  await page.getByRole('tab', { name: /Found/ }).click();
  assert.ok((await page.locator('.list li').count()) >= 3);
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('letter-rush:v1')));
  assert.equal((await saved()).rounds.length, 1);
  assert.deepEqual((await saved()).dropped, [unwanted]);
  // The round is logged for the blind spots: what was found, when, and the route if it was swiped.
  const { log } = (await saved()).rounds[0];
  assert.equal(log.tiles.length, 16);
  assert.equal(log.found[0][0], words[0].word);
  assert.equal(log.found[0][2], phone ? words[0].path.map((c) => c.toString(36)).join('') : '');
  if (!phone) assert.equal(log.wrong[0][0], 'zzzz');
  assert.deepEqual(log.caught.slice(0, 2), [[three.word, 0], [given, 3]], 'words caught, and how much of each was given');
  assert.ok(given.length > 3 && unwanted.length > 3, 'hints are for the longer words');
  await page.getByRole('heading', { name: 'Coaching' }).waitFor();
  assert.ok((await page.locator('.coach li').count()) >= 1);

  // The same board again: it isn't counted twice.
  await button('Replay this board').click();
  await button('Go').click();
  assert.deepEqual((await wordsOnBoard()).map((w) => w.word).sort(), words.map((w) => w.word).sort());
  await button('I’m done').click();
  await button('See the review').click();
  await page.getByText(/Last time on this board/).waitFor();
  assert.equal((await saved()).rounds.length, 1);
  await button('Home').click();

  // Drills
  const review = async () => {
    // With nothing longer than three letters missed, the review comes straight up.
    await page.locator('.catchup-start, .review').waitFor();
    if (await page.locator('.catchup-start').count()) await button('See the review').click();
  };
  for (const [label, id] of [[/Core 1,000/, 'core'], [/Connections/, 'family'], [/Short hops/, 'short'], [/Long haul/, 'long'], [/Return trip/, 'comeback']]) {
    await button(label).click();
    await button('Go').click();
    if (id !== 'short') {
      await button('Give me a letter').click();
      assert.equal((await page.locator('.slots').innerText()).replace(/\s/g, '').length, 1);
      if (phone) assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), `${id} fits the phone without scrolling`);
    }
    await shot(`drill-${id}`);
    await noSideways();
    await button('I’m done').click();
    await review();
    await page.getByRole('heading', { name: /review/ }).waitFor();
    if (id === 'family') await shot('drill-review', true);
    await button('Home').click();
  }

  // Flips: every word a few letters make, on a small board.
  await button(/Flips/).click();
  await button('Go').click();
  const study = await page.evaluate(() => fetch('./words.txt').then((r) => r.text())).then((text) => {
    let prev = '';
    const by = new Map();
    for (const m of text.matchAll(/([A-Z])([a-z]*)([1-4]?)/g)) {
      prev = prev.slice(0, m[1].charCodeAt(0) - 65) + m[2];
      if (prev.length > 4 || !(m[3] === '1' || m[3] === '2')) continue;
      const k = [...prev].sort().join('');
      by.set(k, [...(by.get(k) ?? []), prev]);
    }
    return by;
  });
  let flipped = 0;
  for (let set = 0; set < 3; set++) {
    const letters = await page.locator('.board .letters b').allInnerTexts();
    const answers = study.get(letters.join('').toLowerCase().split('').sort().join('')).filter((w) => w !== unwanted);
    assert.equal(await page.locator('.big-slots li').count(), answers.length);
    if (set === 0) await shot('flips');
    for (const w of answers) {
      const cells = [];
      for (const c of w) cells.push(letters.findIndex((l, i) => l.toLowerCase() === c && !cells.includes(i)));
      await enter({ word: w, path: cells });
      flipped++;
      await page.waitForFunction((n) => document.querySelector('.tally b').textContent === String(n), flipped);
    }
    await page.waitForFunction((was) => [...document.querySelectorAll('.board .letters b')].map((b) => b.innerText).join() !== was, letters.join());
  }
  await noSideways();
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), `${name}: flips fits without scrolling`);
  await button('Show me and move on').click();
  await button('Finish').click();
  await page.getByText('The ones that got away').waitFor();
  await shot('flips-over');
  assert.equal((await saved()).flips[0].found, flipped);
  await button('Home').first().click();

  // Finding every target ends a drill by itself.
  await button(/Return trip/).click();
  await button('Go').click();
  const goal = await page.locator('.slots li').count();
  for (const w of await wordsOnBoard()) {
    if (await page.getByRole('heading', { name: 'Return trip review' }).count()) break;
    if ((await saved()).words[w.word]?.due !== undefined) await enter(w);
  }
  await page.getByText(`${goal}/${goal}`).waitFor();
  await button('Home').click();

  // The clock ends a round.
  await button(/Settings/).click();
  await button('5×5').click();
  await button('1:00').click();
  await button('Go long').click();
  assert.equal(await page.locator('#points-5').inputValue(), '16');
  await noSideways();
  await shot('settings', true);
  await button('Home').click();
  assert.equal((await saved()).rounds[0].table, '1,2,4,7,11,16,5', 'past rounds are rescored');
  await page.clock.install();
  await button(/Start a rush.*5×5 board, 1:00/).click();
  await button('Go').click();
  assert.equal(await page.locator('.board .letters b').count(), 25);
  await shot('five');
  await page.clock.runFor(61_000);
  await button('See the review').click();
  await page.getByRole('heading', { name: 'Rush review' }).waitFor();
  await button('Home').click();

  // A save this version can't read is left alone, and one with the old points is upgraded and rescored.
  const mine = await page.evaluate(() => localStorage.getItem('letter-rush:v1'));
  const open = async (text) => {
    await page.evaluate((t) => localStorage.setItem('letter-rush:v1', t), text);
    await page.reload();
    await button(/Start a rush/).waitFor();
    await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => /Start a rush/.test(b.innerText) && b.disabled));
  };
  await open('{"version":99}');
  assert.equal(await page.evaluate(() => localStorage.getItem('letter-rush:v1')), '{"version":99}');
  const old = JSON.parse(mine);
  old.settings.points = [1, 1, 2, 3, 5, 11];
  delete old.flips;
  for (const r of old.rounds) delete r.table;
  await open(JSON.stringify(old));
  assert.deepEqual((await saved()).settings.points, [1, 2, 3, 4, 5, 6, 1]);
  assert.ok((await saved()).rounds.every((r) => r.table === '1,2,3,4,5,6,1'), `${name}: old rounds are rescored on opening`);
  await open(mine);

  // Progress, with a history to draw.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('letter-rush:v1'));
    const base = s.rounds[0];
    s.rounds = Array.from({ length: 24 }, (_, i) => ({
      ...base, at: Date.now() - (24 - i) * 86_400_000, score: 18 + i + (i % 5) * 3, share: 0.16 + i * 0.008 + (i % 4) * 0.02, words: 12 + Math.round(i / 2) + (i % 3), letters: (12 + i / 2) * (3.6 + i * 0.02), seconds: 90,
      patterns: { s: [9, 22], ed: [2, 9], er: [1, 8], ing: [1, 5], l3: [14, 24], l4: [10, 30], l5: [2, 11], l6: [1, 7] },
    }));
    localStorage.setItem('letter-rush:v1', JSON.stringify(s));
  });
  await page.reload();
  await button(/Progress/).click();
  await page.locator('.trend').waitFor();
  await page.locator('.chart').hover({ position: { x: 150, y: 60 } });
  await page.locator('.chart p:not(.still)').waitFor();
  await noSideways();
  await page.getByRole('heading', { name: 'Blind spots' }).waitFor();
  await page.getByRole('heading', { name: 'Where your points go' }).waitFor();
  await page.getByRole('heading', { name: 'Habits' }).waitFor();
  await page.locator('.core-bar').waitFor();
  assert.equal(await page.locator('.compass text').count(), 8);
  assert.ok(await page.evaluate(() => {
    const box = document.querySelector('.compass').getBoundingClientRect();
    return [...document.querySelectorAll('.compass text')].every((t) => {
      const r = t.getBoundingClientRect();
      return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom;
    });
  }), `${name}: the compass shows its labels whole`);
  await shot('progress', true);

  assert.deepEqual(errors, []);

  // With no network, as an installed app may be.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await button(/Start a rush/).click();
  await button('Go').click();
  assert.ok(await page.evaluate(() => document.fonts.check('700 20px "Overpass Variable"')), 'the font works offline');
  console.log(`${name}: ok`);
  await context.close();
}

try {
  const results = await Promise.allSettled([
    run('phone', iphone, true),
    run('computer', { viewport: { width: 1440, height: 900 } }, false),
  ]);
  for (const r of results) if (r.status === 'rejected') console.error(r.reason);
  if (results.some((r) => r.status === 'rejected')) process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
