import type { BoardWord } from './board';
import { isCore } from './core';
import { extensions, PATTERNS, type Pattern, patternOf } from './families';
import type { Mode, Round } from './rounds';
import { type PointTable, points } from './score';
import type { RoundLog } from './store';
import { type Dictionary, sortLetters, STUDY_TIER } from './words';

export interface Tip {
  title: string;
  text: string;
  /** Points left behind. */
  lost: number;
  drill?: Mode | 'flips';
}

const MAX_TIPS = 3;
/** Seconds without a find worth mentioning. */
const STUCK = 12;
const ENDINGS: Pattern[] = ['s', 'ed', 'er', 'ing', 'y', 're'];

/** Words that a found word leads straight to, by adding letters and by rearranging them. */
export function leads(found: readonly string[]) {
  const longer = new Set(found.flatMap(extensions));
  const letters = new Map<string, string[]>();
  for (const f of found) letters.set(sortLetters(f), [...(letters.get(sortLetters(f)) ?? []), f]);
  return {
    stretch: (w: string) => longer.has(w),
    flip: (w: string) => (letters.get(sortLetters(w)) ?? []).some((f) => f !== w),
  };
}

/** The longest stretch without a find: from, to and how long, in seconds. */
export function longestGap(log: RoundLog, seconds: number): { from: number; to: number; length: number } {
  const times = [0, ...log.found.map((f) => f[1]), Math.round(seconds)];
  let best = { from: 0, to: 0, length: 0 };
  times.slice(1).forEach((to, i) => {
    if (to - times[i] > best.length) best = { from: times[i], to, length: to - times[i] };
  });
  return best;
}

/** The parts of a board, as the tiles in them. The middle row and column of a 5×5 belong to no quarter. */
export function areas(size: number): Record<string, number[]> {
  const half = Math.floor(size / 2);
  const cells = Array.from({ length: size * size }, (_, i) => i);
  const quarter = (down: boolean, right: boolean) =>
    cells.filter((c) => {
      const y = Math.floor(c / size);
      const x = c % size;
      return (down ? y >= size - half : y < half) && (right ? x >= size - half : x < half);
    });
  return { 'top left': quarter(false, false), 'top right': quarter(false, true), 'bottom left': quarter(true, false), 'bottom right': quarter(true, true) };
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** What to work on, from one rush: the few things that cost the most points. `missed` comes most useful first. */
export function coach(round: Round, found: readonly string[], missed: readonly BoardWord[], log: RoundLog, seconds: number, table: PointTable, dict: Dictionary): Tip[] {
  if (round.mode !== 'rush' || !missed.length) return [];
  const got = new Set(found);
  const worth = (words: readonly { word: string }[]) => words.reduce((n, w) => n + points(w.word, table), 0);
  const gone = new Set(missed.map((w) => w.word));
  const study = round.all.filter((w) => w.tier <= STUDY_TIER && (got.has(w.word) || gone.has(w.word)));
  /** A tip before its examples are chosen. `rank` is the points lost, weighted by how easily they could be won back. */
  const drafts: { title: string; rank: number; lost: number; drill?: Tip['drill']; words: BoardWord[]; say: (examples: string) => string }[] = [];

  const lead = leads(found);
  const stretch = missed.filter((w) => lead.stretch(w.word));
  if (stretch.length >= 2)
    drafts.push({ title: 'Stretch what you find', rank: worth(stretch) * 1.6, lost: worth(stretch), drill: 'family', words: stretch,
      say: (x) => `${stretch.length} words you missed were longer versions of ones you’d found, worth ${worth(stretch)} points: ${x}.` });
  const flip = missed.filter((w) => !lead.stretch(w.word) && lead.flip(w.word));
  if (flip.length >= 2)
    drafts.push({ title: 'Flip what you find', rank: worth(flip) * 1.6, lost: worth(flip), drill: 'flips', words: flip,
      say: (x) => `${flip.length} words you missed used the same letters as ones you’d found, worth ${worth(flip)} points: ${x}.` });

  const ending = ENDINGS.map((p) => {
    const here = study.filter((w) => patternOf(w.word, dict) === p);
    return { p, total: worth(here), left: missed.filter((w) => here.includes(w)) };
  }).sort((a, b) => worth(b.left) - worth(a.left))[0];
  if (ending.left.length >= 3 && worth(ending.left) >= ending.total * 0.6)
    drafts.push({ title: PATTERNS[ending.p], rank: worth(ending.left), lost: worth(ending.left), drill: 'family', words: ending.left,
      say: (x) => `These were worth ${ending.total} points here and you got ${ending.total - worth(ending.left)}. You missed ${x}.` });

  const core = missed.filter((w) => isCore(w.word));
  if (core.length >= 5)
    drafts.push({ title: 'Words that keep coming up', rank: worth(core) * 0.4, lost: worth(core), drill: 'core', words: core,
      say: (x) => `You missed ${core.length} of the Core 1,000, worth ${worth(core)} points: ${x}.` });

  // A part of the board that gave far less than the rest of it.
  const overall = 1 - worth(missed) / (worth(study) || 1);
  const quiet = Object.entries(areas(round.board.size))
    .map(([name, cells]) => {
      const through = study.filter((w) => w.path.filter((c) => cells.includes(c)).length >= 2);
      const left = missed.filter((w) => through.includes(w));
      return { name, left, share: 1 - worth(left) / (worth(through) || 1) };
    })
    .filter((a) => a.left.length >= 5 && a.share < overall * 0.5)
    .sort((a, b) => a.share - b.share)[0];
  if (quiet && found.length >= 5)
    drafts.push({ title: `The ${quiet.name}`, rank: worth(quiet.left) * 0.6, lost: worth(quiet.left), words: quiet.left,
      say: (x) => `You found ${Math.round(quiet.share * 100)}% of the points there, against ${Math.round(overall * 100)}% on the whole board. It had ${x}.` });

  // Each word is an example once. A tip left with none of its own says nothing the others haven't.
  const used = new Set<string>();
  const examples = (words: readonly BoardWord[], n = 3) => {
    const fresh = words.filter((w) => !used.has(w.word)).slice(0, n);
    fresh.forEach((w) => used.add(w.word));
    return fresh.map((w) => w.word.toUpperCase()).join(', ');
  };
  const top: Tip[] = [];
  for (const d of drafts.sort((a, b) => b.rank - a.rank)) {
    if (top.length === MAX_TIPS || d.words.filter((w) => !used.has(w.word)).length < 2) continue;
    top.push({ title: d.title, text: d.say(examples(d.words)), lost: d.lost, drill: d.drill });
  }
  const gap = longestGap(log, seconds);
  if (gap.length >= STUCK && found.length) {
    const easy = examples(missed.filter((w) => w.word.length <= 4), 2);
    top.push({ title: 'When you got stuck', lost: 0,
      text: `You went ${gap.length} seconds without a word, from ${clock(gap.from)} to ${clock(gap.to)}. When that happens, move to another part of the board and look for an easy one${easy && `, such as ${easy}`}.` });
  }
  return top;
}
