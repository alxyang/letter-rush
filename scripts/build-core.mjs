// Builds src/engine/core-words.ts: the 1,000 words worth most over thousands of the game's own boards
// (how often each turns up, times its points). Run again after changing the word list, the boards or the points.
import { writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'vite';

const BOARDS = 16000;
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (f) => vite.ssrLoadModule(`/src/engine/${f}.ts`);
const [{ Dictionary }, { solve }, { randomBoard }, { seeded }, { points, POINT_PRESETS }] = await Promise.all(['words', 'board', 'generate', 'random', 'score'].map(load));
const dict = new Dictionary(readFileSync('public/words.txt', 'utf8'));
const rng = seeded(2026);
const table = POINT_PRESETS[0].table;
const worth = new Map();
let total = 0;
for (let i = 0; i < BOARDS; i++)
  for (const { word, tier } of solve(randomBoard(4, rng), dict)) {
    if (tier > 2) continue;
    const p = points(word, table);
    total += p;
    worth.set(word, (worth.get(word) ?? 0) + p);
  }
const core = [...worth].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 1000);
const share = core.reduce((n, [, v]) => n + v, 0) / total;
const lines = core.map(([w]) => w).join(' ').replace(/(.{1,150})(?: |$)/g, "  '$1 ' +\n").replace(/ ' \+\n$/, "'");
writeFileSync('src/engine/core-words.ts', `// Made by scripts/build-core.mjs. The words worth most on the game's boards, best first.\nexport const CORE_WORDS: readonly string[] = (\n${lines}\n).split(' ');\n\n/** Share of all the points on an average board that these hold. */\nexport const CORE_SHARE = ${share.toFixed(3)};\n`);
console.log(core.length, 'words hold', (share * 100).toFixed(1) + '% of', (total / BOARDS).toFixed(1), 'points a board;', core.slice(0, 25).map((c) => c[0]).join(' '));
await vite.close();
