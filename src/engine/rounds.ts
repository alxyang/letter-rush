import { type Board, type BoardWord, solve } from './board';
import { CORE, coreState } from './core';
import { family } from './families';
import { packedBoard, seededBoard, toTiles } from './generate';
import { type Rng, pick, shuffle } from './random';
import { type Save, comebacks, dueComebacks } from './store';
import { type Dictionary, STUDY_TIER } from './words';

export type Mode = 'rush' | 'family' | 'short' | 'long' | 'core' | 'comeback';

export interface Round {
  mode: Mode;
  board: Board;
  /** Every word on the board that is long enough to play. */
  all: BoardWord[];
  /** The words to find in a drill, shortest first. Empty in a rush, where every word counts. */
  targets: string[];
  /** The word a family drill starts from. */
  base?: string;
  seconds: number;
  /** Played before, so it stays out of the progress chart. */
  replay?: { score: number; share: number };
}

/** Fewest study words a board may hold, so no round is a dud. */
const MIN_STUDY = { 4: 35, 5: 70 };

const study = (words: BoardWord[]) => words.filter((w) => w.tier <= STUDY_TIER);
const byLength = (a: string, b: string) => a.length - b.length || a.localeCompare(b);

export function rushRound(dict: Dictionary, save: Save, rng: Rng): Round {
  const { size, seconds, minLength, mixIn } = save.settings;
  const due = mixIn ? shuffle(dueComebacks(save).filter((w) => w.length >= minLength), rng).slice(0, 2) : [];
  let best: Round | null = null;
  for (let i = 0; i < 40; i++) {
    const board = seededBoard(size, due, rng);
    const all = solve(board, dict, minLength);
    const round: Round = { mode: 'rush', board, all, targets: [], seconds };
    if (study(all).length >= MIN_STUDY[size] * (minLength === 4 ? 0.5 : 1)) return round;
    if (!best || study(all).length > study(best.all).length) best = round;
  }
  return best!;
}

/** Find the relatives of a word that is given: PLATE, then PLATES, PLATED, PETAL and so on. */
export function familyRound(dict: Dictionary, save: Save, rng: Rng): Round {
  const bases = dict.words.filter((w, i) => dict.tiers[i] === 1 && w.length >= 4 && w.length <= 5 && toTiles(w));
  // Half the time, start from a word whose relatives have been missed before.
  const missed = comebacks(save).map((c) => c.word);
  const near = bases.filter((b) => missed.some((m) => m.startsWith(b) && m !== b));
  let best: Round | null = null;
  for (let i = 0; i < 60; i++) {
    const base = near.length && rng() < 0.5 ? pick(near, rng) : pick(bases, rng);
    const kin = family(base, dict).filter((w) => w.length <= 9 && toTiles(w));
    if (kin.length < 5) continue;
    const board = packedBoard(4, [base, ...shuffle(kin, rng).slice(0, 9)], rng, 1200);
    const all = solve(board, dict);
    const on = new Set(all.map((w) => w.word));
    if (!on.has(base)) continue;
    const targets = kin.filter((w) => on.has(w)).sort(byLength);
    const round: Round = { mode: 'family', board, all, targets, base, seconds: 75 };
    if (targets.length >= 5) return round;
    if (!best || targets.length > best.targets.length) best = round;
  }
  return best!;
}

/** Only 3- and 4-letter words count. */
export function shortRound(dict: Dictionary, save: Save, rng: Rng): Round {
  const due = shuffle(dueComebacks(save).filter((w) => w.length <= 4), rng).slice(0, 4);
  for (let i = 0; ; i++) {
    const board = seededBoard(4, due, rng);
    const all = solve(board, dict).filter((w) => w.word.length <= 4);
    const targets = all.filter((w) => w.tier === 1).map((w) => w.word).sort(byLength);
    if (targets.length >= 18 || i > 40) return { mode: 'short', board, all, targets, seconds: 60 };
  }
}

/** At least three common words of six letters or more. */
export function longRound(dict: Dictionary, save: Save, rng: Rng): Round {
  const pool = dict.words.filter((w, i) => dict.tiers[i] === 1 && w.length >= 6 && w.length <= 8 && toTiles(w));
  const due = dueComebacks(save).filter((w) => w.length >= 6 && w.length <= 8);
  let best: Round | null = null;
  for (let i = 0; i < 40; i++) {
    const first = due.length && rng() < 0.5 ? pick(due, rng) : pick(pool, rng);
    const chosen = [first];
    // Add words that reuse the letters already there, so they all fit on sixteen tiles.
    for (let k = 0; k < 3; k++) {
      const have = chosen.join('');
      const extra = (w: string) => [...w].reduce((left, c) => left.replace(c, ''), have).length + w.length - have.length;
      const options = Array.from({ length: 150 }, () => pick(pool, rng)).filter((w) => !chosen.some((c) => c.slice(0, 5) === w.slice(0, 5)));
      options.sort((a, b) => extra(a) - extra(b));
      chosen.push(options[0]);
    }
    const board = packedBoard(4, chosen, rng, 1800);
    const all = solve(board, dict).filter((w) => w.word.length >= 6);
    const targets = study(all).map((w) => w.word).sort(byLength);
    const round: Round = { mode: 'long', board, all, targets, seconds: 120 };
    if (targets.length >= 3 && targets.length <= 12) return round;
    if (!best || Math.min(targets.length, 12) > Math.min(best.targets.length, 12)) best = round;
  }
  return best!;
}

/** Words missed before, hidden on a new board. Null when there are none. */
export function comebackRound(dict: Dictionary, save: Save, rng: Rng): Round | null {
  const waiting = comebacks(save).map((c) => c.word).filter((w) => dict.has(w) && toTiles(w) && w.length <= 10);
  if (!waiting.length) return null;
  const due = new Set(dueComebacks(save));
  const chosen = [...shuffle(waiting.filter((w) => due.has(w)), rng), ...waiting.filter((w) => !due.has(w))].slice(0, 5);
  let best: Round | null = null;
  for (let i = 0; i < 8; i++) {
    const board = packedBoard(4, chosen, rng, 2000);
    const all = solve(board, dict);
    const on = new Set(all.map((w) => w.word));
    const targets = waiting.filter((w) => on.has(w)).sort(byLength);
    const round: Round = { mode: 'comeback', board, all, targets, seconds: 90 };
    if (chosen.every((w) => on.has(w))) return round;
    if (!best || targets.length > best.targets.length) best = round;
  }
  return best!.targets.length ? best : null;
}

/** A board packed with words from the core list that aren't learned yet: missed ones first, then the next most valuable. */
export function coreRound(dict: Dictionary, save: Save, rng: Rng): Round {
  const todo = CORE.filter((w) => dict.isStudy(w) && toTiles(w) && coreState(save.words[w]) !== 'learned');
  const met = todo.filter((w) => save.words[w]);
  const pool = todo.length ? todo : CORE.filter((w) => dict.isStudy(w));
  const wanted = new Set(todo);
  let best: Round | null = null;
  for (let i = 0; i < 12; i++) {
    const chosen = [...new Set([...shuffle(met.slice(0, 60), rng).slice(0, 4), ...shuffle(pool.slice(0, 120), rng)])].slice(0, 9);
    const board = packedBoard(4, chosen, rng, 900);
    const all = solve(board, dict);
    // Learned words on the board don't need asking for, unless there is little else.
    const here = all.map((w) => w.word).filter((w) => pool.includes(w) && (wanted.has(w) || !todo.length));
    const targets = here.slice().sort((a, b) => CORE.indexOf(a) - CORE.indexOf(b)).slice(0, 16).sort(byLength);
    const round: Round = { mode: 'core', board, all, targets, seconds: 90 };
    if (targets.length >= 12) return round;
    if (!best || targets.length > best.targets.length) best = round;
  }
  return best!;
}

export function makeRound(mode: Mode, dict: Dictionary, save: Save, rng: Rng): Round | null {
  switch (mode) {
    case 'rush': return rushRound(dict, save, rng);
    case 'family': return familyRound(dict, save, rng);
    case 'short': return shortRound(dict, save, rng);
    case 'long': return longRound(dict, save, rng);
    case 'core': return coreRound(dict, save, rng);
    case 'comeback': return comebackRound(dict, save, rng);
  }
}
