// Builds public/words.txt from open word lists (see THIRD_PARTY.md).
//
// Every word gets a tier: 1 common, 2 familiar, 3 rare, 4 accepted but never suggested (crude words).
// Format: words in order, each "<shared prefix length as a capital letter, A=0><rest of the word><tier, left off when 3>".
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const all = require('an-array-of-english-words');
const scowl = require('wordlist-english');
const crude = new Set(require('naughty-words').en);

const level = new Map();
for (const [name, words] of Object.entries(scowl)) {
  const m = name.match(/^english\/(?:american\/)?(\d+)$/);
  if (!m) continue;
  for (const w of words) level.set(w, Math.min(level.get(w) ?? 99, Number(m[1])));
}
const isCrude = (w) => [w, w.replace(/s$/, ''), w.replace(/(ed|er|ing|y)$/, '')].some((x) => crude.has(x));
const tier = (w) => {
  if (isCrude(w)) return 4;
  const l = level.get(w) ?? 99;
  return l <= 35 ? 1 : l <= 50 ? 2 : 3;
};

const words = [...new Set(all)].filter((w) => /^[a-z]{3,12}$/.test(w)).sort();
let out = '';
let prev = '';
const count = [0, 0, 0, 0, 0];
for (const w of words) {
  let p = 0;
  while (p < prev.length && p < w.length && prev[p] === w[p]) p++;
  const t = tier(w);
  count[t]++;
  out += String.fromCharCode(65 + p) + w.slice(p) + (t === 3 ? '' : t);
  prev = w;
}
writeFileSync(new URL('../public/words.txt', import.meta.url), out);
console.log(`${words.length} words (${count.slice(1).join(' / ')} by tier), ${out.length} bytes, ${gzipSync(out).length} gzipped`);
