import { type Board, type BoardWord, solve } from './board';
import { isCore } from './core';
import { type Pattern, patternOf, relation } from './families';
import type { Round } from './rounds';
import { type PointTable, points } from './score';
import { type RoundLog, type RoundRecord, type Save, addComeback, comebacks, countWord } from './store';
import { type Dictionary, STUDY_TIER } from './words';

/** Several misses that one found word should have led to. */
export interface Cluster {
  found: string;
  missed: string[];
}

export interface Review {
  score: number;
  found: string[];
  /** Study words found, and how many there were. */
  studyFound: number;
  studyTotal: number;
  /** Share of the study words' points found, 0 to 1. */
  share: number;
  /** Most useful first. */
  missed: BoardWord[];
  /** Obscure words nobody need feel bad about. */
  missedRare: BoardWord[];
  clusters: Cluster[];
  /** The misses added to the comebacks. */
  added: string[];
}

const MAX_NEW_COMEBACKS = 6;
/** Words that turn up on many boards are worth learning ahead of others worth the same. */
const CORE_BOOST = 1.5;
/** No more are added past this, so the list stays short enough to clear. */
export const MAX_COMEBACKS = 30;

/** The words a round is judged on: its targets in a drill, else every study word on the board. */
const goals = (round: Round, save: Save) => {
  const t = new Set(round.targets);
  return round.all.filter((w) => (round.mode === 'rush' ? w.tier <= STUDY_TIER : t.has(w.word)) && !save.dropped.includes(w.word));
};

/** The missed words to chase after a round. Three-letter ones can still be found then, but there are too many to ask for. */
const CHASE_FROM = 4;
export const toChase = <W extends { word: string }>(missed: readonly W[]) => missed.filter((w) => w.word.length >= CHASE_FROM);

/** How many letters to give away: the first, then half, then the whole word. */
export const hintLetters = (word: string, step: number) =>
  step >= 3 ? word.length : step === 2 ? Math.max(2, Math.ceil(word.length / 2)) : 1 + Number(word.startsWith('qu'));

export function review(round: Round, found: readonly string[], save: Save): Review {
  const table: PointTable = save.settings.points;
  const got = new Set(found);
  const goal = goals(round, save);
  const total = goal.reduce((n, w) => n + points(w.word, table), 0);
  const earned = goal.reduce((n, w) => n + (got.has(w.word) ? points(w.word, table) : 0), 0);

  // Useful: worth points, common, missed before, and close to a word that was found.
  const known = round.base ? [...found, round.base] : found;
  const related = new Map<string, string>();
  for (const w of goal) {
    if (got.has(w.word)) continue;
    const from = known.filter((f) => relation(f, w.word)).sort((a, b) => b.length - a.length)[0];
    if (from) related.set(w.word, from);
  }
  const useful = (w: BoardWord) => {
    const s = save.words[w.word];
    const misses = s ? Math.min(s.seen - s.found, 4) : 0;
    return (points(w.word, table) + (related.has(w.word) ? 1.5 : 0)) * (w.tier === 1 ? 1 : 0.5) * (isCore(w.word) ? CORE_BOOST : 1) * (1 + misses * 0.25);
  };
  const missed = goal
    .filter((w) => !got.has(w.word))
    .map((w) => ({ w, u: useful(w) }))
    .sort((a, b) => b.u - a.u || a.w.word.length - b.w.word.length || a.w.word.localeCompare(b.w.word))
    .map((x) => x.w);

  const groups = new Map<string, string[]>();
  for (const w of missed) {
    const from = related.get(w.word);
    if (from) groups.set(from, [...(groups.get(from) ?? []), w.word]);
  }
  const room = Math.max(0, Math.min(MAX_NEW_COMEBACKS, MAX_COMEBACKS - comebacks(save).length));
  const worth = (c: Cluster) => c.missed.reduce((n, w) => n + points(w, table), 0);
  const clusters = [...groups].map(([f, m]) => ({ found: f, missed: m })).sort((a, b) => worth(b) - worth(a)).slice(0, 3);

  return {
    score: found.reduce((n, w) => n + points(w, table), 0),
    found: [...found].sort((a, b) => b.length - a.length || a.localeCompare(b)),
    studyFound: goal.length - missed.length,
    studyTotal: goal.length,
    share: total ? earned / total : 0,
    missed,
    missedRare: round.mode === 'rush' ? round.all.filter((w) => w.tier === 3 && !got.has(w.word)).sort((a, b) => b.word.length - a.word.length) : [],
    clusters,
    // The core drill keeps its own track of what to bring back.
    added: round.mode === 'core' ? [] : missed.filter((w) => w.tier === 1 && save.words[w.word]?.due === undefined).slice(0, room).map((w) => w.word),
  };
}

/** Writes a finished round into the save: word counts, comebacks and, for a new rush, the progress chart. */
export function record(round: Round, r: Review, seconds: number, save: Save, dict: Dictionary, log?: RoundLog): void {
  if (round.replay) return;
  save.turn++;
  const got = new Set(r.found);
  const goal = goals(round, save);
  for (const w of goal) countWord(save, w.word, got.has(w.word));
  for (const w of r.added) addComeback(save, w);
  if (round.mode !== 'rush') return;
  const patterns: RoundRecord['patterns'] = {};
  for (const w of goal) {
    const p: Pattern = patternOf(w.word, dict);
    const n = (patterns[p] ??= [0, 0]);
    n[1]++;
    if (got.has(w.word)) n[0]++;
  }
  save.rounds.push({
    at: Date.now(),
    score: r.score,
    share: r.share,
    words: r.found.length,
    letters: r.found.reduce((n, w) => n + w.length, 0),
    seconds: Math.max(1, Math.round(seconds)),
    size: round.board.size,
    patterns,
    table: save.settings.points.join(),
    ...(log && { log }),
  });
}

/** Scores past rounds again by the current points, so they can be compared. Only rounds with a log can be. True if any changed. */
export function rescore(save: Save, dict: Dictionary): boolean {
  let changed = false;
  const table = save.settings.points;
  const key = table.join();
  for (const r of save.rounds) {
    if (!r.log || r.table === key) continue;
    const board: Board = { size: r.size, tiles: r.log.tiles };
    const got = new Set(r.log.found.map((f) => f[0]));
    let total = 0;
    let earned = 0;
    for (const w of solve(board, dict, r.log.minLength)) {
      if (w.tier > STUDY_TIER) continue;
      total += points(w.word, table);
      if (got.has(w.word)) earned += points(w.word, table);
    }
    r.score = [...got].reduce((n, w) => n + points(w, table), 0);
    r.share = total ? earned / total : 0;
    r.table = key;
    changed = true;
  }
  return changed;
}
