import { type Board, onlyRoute, solve } from './board';
import { areas, leads, longestGap } from './coach';
import { toChase } from './review';
import { type PointTable, points, POINT_PRESETS } from './score';
import type { RoundRecord } from './store';
import { type Dictionary, STUDY_TIER } from './words';

/**
 * Looks for habits: kinds of route, places and letter pairs a player finds less often than their own results
 * say they should. Every word on a past board gets a chance of being found, from how often this player finds words
 * of that length and commonness and how well that round went. A habit is a kind of word whose finds fall well short of
 * those chances, by more than luck would explain.
 */

export const DIRECTIONS = ['right', 'down-right', 'down', 'down-left', 'left', 'up-left', 'up', 'up-right'] as const;
export type Direction = (typeof DIRECTIONS)[number];
export const TURNS = ['straight', 'slight', 'square', 'sharp'] as const;
export type Turn = (typeof TURNS)[number];
export const STARTS = ['corner', 'edge', 'middle'] as const;
export type Start = (typeof STARTS)[number];

export const AREAS = ['top left', 'top right', 'bottom left', 'bottom right'] as const;
export type Area = (typeof AREAS)[number];

/** Something to get better at, now and in the rounds before. Shares run 0 to 1; `gap` is in seconds. */
export interface Habit {
  key: 'stretch' | 'flip' | 'spot' | 'gap' | 'wrong';
  now: number;
  before: number | null;
}

/** Points missed in an average rush, by why. Each missed word counts once, under the first that fits. */
export interface Losses {
  /** Longer versions of words that were found. */
  stretch: number;
  /** The same letters as a word that was found. */
  flip: number;
  /** Found afterwards, so known but not spotted in time. */
  late: number;
  /** Only found afterwards once the whole word was given. */
  unknown: number;
  /** Other three-letter words, which aren't chased after a round. */
  short: number;
  rest: number;
}

export interface Finding<K extends string = string> {
  key: K;
  /** Finds as a share of what was expected: 1 is typical for this player, 0.5 is half as many. */
  ratio: number;
  /** How far from typical, in standard errors. */
  z: number;
  /** Words on the boards that had this in them, and how many were found. */
  seen: number;
  found: number;
  verdict: 'weak' | 'strong' | null;
}

export interface Insights {
  /** Rounds looked at. */
  rounds: number;
  directions: Finding<Direction>[];
  turns: Finding<Turn>[];
  starts: Finding<Start>[];
  areas: Finding<Area>[];
  /** Letter pairs clearly overlooked, worst first, with a few of the words missed. */
  pairs: (Finding & { missed: string[] })[];
  /** Share of finds made in each third of the clock, or null without enough timed rounds. */
  pace: [number, number, number] | null;
  habits: Habit[];
  losses: Losses | null;
  /** Words that had to be given in full and haven't been found since, newest first. */
  toLearn: string[];
}

/** Rounds needed before anything is said, and before letter pairs are: there are far more pairs to be fooled by. */
export const MIN_ROUNDS = 10;
export const MIN_ROUNDS_PAIRS = 25;
const MAX_ROUNDS = 100;
const MIN_FOUND = 3;
/** Rounds in "now", and in "before"; and the fewest either can be judged on. */
const RECENT = 15;
const FEWEST = 5;
/** Standard errors needed to call something a habit. Higher for pairs, as over a hundred are tested at once. */
const SURE = 2.6;
/** Turns and starting places get dragged along by a strong habit of another kind, so they need more. */
const SURE_SHAPE = 3.2;
const SURE_PAIR = 3.3;

class Tally {
  observed = 0;
  expected = 0;
  /** Variance if every word were independent, and as actually seen from round to round. The larger is used. */
  variance = 0;
  between = 0;
  seen = 0;
  found = 0;
  private gap = 0;
  add(p: number, hit: boolean, weight = 1): void {
    this.observed += hit ? weight : 0;
    this.expected += p * weight;
    this.variance += p * (1 - p) * weight * weight;
    this.gap += ((hit ? 1 : 0) - p) * weight;
    this.seen++;
    if (hit) this.found++;
  }
  endRound(): void {
    this.between += this.gap * this.gap;
    this.gap = 0;
  }
  finding<K extends string>(key: K, sure: number, enough: boolean): Finding<K> {
    const spread = Math.sqrt(Math.max(this.variance, this.between));
    const z = spread ? (this.observed - this.expected) / spread : 0;
    const ratio = this.expected ? this.observed / this.expected : 1;
    const verdict = !enough || this.expected < 4 || Math.abs(z) < sure ? null : ratio < 0.85 ? 'weak' : ratio > 1.15 ? 'strong' : null;
    return { key, ratio, z, seen: this.seen, found: this.found, verdict };
  }
}

const kind = (word: string, tier: number) => `${Math.min(word.length, 6)}${tier}`;
const angle = (from: number, to: number, size: number) =>
  (Math.round(Math.atan2(Math.floor(to / size) - Math.floor(from / size), (to % size) - (from % size)) / (Math.PI / 4)) + 8) % 8;

export function startOf(cell: number, size: number): Start {
  const out = (n: number) => n === 0 || n === size - 1;
  const sides = Number(out(cell % size)) + Number(out(Math.floor(cell / size)));
  return sides === 2 ? 'corner' : sides === 1 ? 'edge' : 'middle';
}

export function analyse(rounds: readonly RoundRecord[], dict: Dictionary, dropped: readonly string[] = [], table: PointTable = POINT_PRESETS[0].table): Insights {
  const logged = rounds.filter((r) => r.log && r.log.found.length >= MIN_FOUND).slice(-MAX_ROUNDS);
  const skip = new Set(dropped);
  const played = logged.map((r) => {
    const board: Board = { size: r.size, tiles: r.log!.tiles };
    const got = new Set(r.log!.found.map((f) => f[0]));
    const words = solve(board, dict, r.log!.minLength).filter((w) => w.tier <= STUDY_TIER && !skip.has(w.word));
    return { round: r, log: r.log!, board, words: words.map((w) => ({ word: w.word, kind: kind(w.word, w.tier), hit: got.has(w.word) })) };
  });

  // How often this player finds each kind of word.
  const rates = new Map<string, [number, number]>();
  for (const { words } of played)
    for (const w of words) {
      const r = rates.get(w.kind) ?? [0, 0];
      rates.set(w.kind, [r[0] + Number(w.hit), r[1] + 1]);
    }
  const rate = (k: string) => (rates.get(k)![0] + 0.2) / (rates.get(k)![1] + 1);

  const make = <K extends string>(keys: readonly K[]) => new Map(keys.map((k) => [k, new Tally()]));
  const directions = make(DIRECTIONS);
  const turns = make(TURNS);
  const starts = make(STARTS);
  const places = make(AREAS);
  const pairs = new Map<string, Tally>();
  const missedWith = new Map<string, Map<string, number>>();

  for (const { board, words } of played) {
    const quarters = areas(board.size);
    const typical = words.reduce((n, w) => n + rate(w.kind), 0);
    const form = words.filter((w) => w.hit).length / typical;
    for (const w of words) {
      const p = Math.min(0.95, rate(w.kind) * form);
      for (const pair of new Set(Array.from({ length: w.word.length - 1 }, (_, i) => w.word.slice(i, i + 2)))) {
        if (!pairs.has(pair)) pairs.set(pair, new Tally());
        pairs.get(pair)!.add(p, w.hit);
        if (!w.hit) {
          const m = missedWith.get(pair) ?? new Map<string, number>();
          missedWith.set(pair, m.set(w.word, (m.get(w.word) ?? 0) + p));
        }
      }
      // A word that could be swiped two ways says nothing sure about the way it was missed.
      const route = onlyRoute(board, w.word);
      if (!route || route.length < 2) continue;
      starts.get(startOf(route[0], board.size))!.add(p, w.hit);
      for (const a of AREAS) {
        const n = route.filter((c) => quarters[a].includes(c)).length;
        if (n) places.get(a)!.add(p, w.hit, n / route.length);
      }
      const steps = route.slice(1).map((c, i) => angle(route[i], c, board.size));
      const share = new Map<number, number>();
      for (const s of steps) share.set(s, (share.get(s) ?? 0) + 1 / steps.length);
      for (const [s, n] of share) directions.get(DIRECTIONS[s])!.add(p, w.hit, n);
      const bends = steps.slice(1).map((s, i) => Math.min((s - steps[i] + 8) % 8, (steps[i] - s + 8) % 8));
      const bent = new Map<number, number>();
      for (const b of bends) bent.set(b, (bent.get(b) ?? 0) + 1 / bends.length);
      for (const [b, n] of bent) turns.get(TURNS[Math.min(b, 3)])!.add(p, w.hit, n);
    }
    for (const group of [directions, turns, starts, places, pairs]) for (const t of group.values()) t.endRound();
  }

  const enough = played.length >= MIN_ROUNDS;
  const list = <K extends string>(group: Map<K, Tally>, sure: number) => [...group].map(([k, t]) => t.finding(k, sure, enough));

  const thirds = [0, 0, 0];
  let timed = 0;
  for (const r of logged) {
    if (r.seconds < 45) continue;
    timed++;
    for (const [, at] of r.log!.found) thirds[Math.min(2, Math.floor((at / r.seconds) * 3))]++;
  }

  // What the finds in each round led to, and what became of the misses.
  type Played = (typeof played)[number];
  const measure = (set: Played[]): Record<Habit['key'], number | null> => {
    const n = { stretch: [0, 0], flip: [0, 0], spot: [0, 0], wrong: [0, 0] };
    const tally = (k: keyof typeof n, hit: boolean) => {
      n[k][1]++;
      if (hit) n[k][0]++;
    };
    for (const { log, words } of set) {
      const lead = leads(log.found.map((f) => f[0]));
      for (const w of words) {
        if (lead.stretch(w.word)) tally('stretch', w.hit);
        if (lead.flip(w.word)) tally('flip', w.hit);
      }
      for (const c of toChase((log.caught ?? []).map(([word, given]) => ({ word, given })))) tally('spot', c.given < 3);
      for (const _ of log.found) tally('wrong', false);
      for (const _ of log.wrong) tally('wrong', true);
    }
    const share = ([a, b]: number[]) => (b >= 10 ? a / b : null);
    const enough = set.length >= FEWEST;
    return {
      stretch: enough ? share(n.stretch) : null,
      flip: enough ? share(n.flip) : null,
      spot: enough ? share(n.spot) : null,
      wrong: enough ? share(n.wrong) : null,
      gap: enough ? set.reduce((s, r) => s + longestGap(r.log, r.round.seconds).length, 0) / set.length : null,
    };
  };
  const recent = played.slice(-RECENT);
  const now = measure(recent);
  const before = measure(played.slice(-2 * RECENT, -RECENT));
  const habits = (Object.keys(now) as Habit['key'][]).flatMap((key) => (now[key] === null ? [] : [{ key, now: now[key]!, before: before[key] }]));

  let losses: Losses | null = null;
  if (recent.length >= FEWEST) {
    losses = { stretch: 0, flip: 0, late: 0, unknown: 0, short: 0, rest: 0 };
    for (const { log, words } of recent) {
      const lead = leads(log.found.map((f) => f[0]));
      const caught = new Map(log.caught ?? []);
      for (const w of words) {
        if (w.hit) continue;
        const why = lead.stretch(w.word) ? 'stretch' : lead.flip(w.word) ? 'flip' : !caught.has(w.word) ? (toChase([w]).length ? 'rest' : 'short') : caught.get(w.word)! < 3 ? 'late' : 'unknown';
        losses[why] += points(w.word, table) / recent.length;
      }
    }
  }

  const given = new Map<string, true>();
  for (const { log } of played) {
    for (const [w] of log.found) given.delete(w);
    for (const [w, step] of log.caught ?? []) {
      given.delete(w);
      if (step === 3 && !skip.has(w)) given.set(w, true);
    }
  }
  const total = thirds[0] + thirds[1] + thirds[2];

  return {
    rounds: played.length,
    directions: list(directions, SURE),
    turns: list(turns, SURE_SHAPE),
    starts: list(starts, SURE_SHAPE),
    areas: list(places, SURE_SHAPE),
    pairs: [...pairs]
      .map(([k, t]) => t.finding(k, SURE_PAIR, played.length >= MIN_ROUNDS_PAIRS))
      .filter((f) => f.verdict === 'weak')
      .sort((a, b) => a.z - b.z)
      .slice(0, 6)
      .map((f) => ({ ...f, missed: [...(missedWith.get(f.key) ?? [])].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w) })),
    pace: timed >= 5 && total ? [thirds[0] / total, thirds[1] / total, thirds[2] / total] : null,
    habits,
    losses,
    toLearn: [...given.keys()].reverse().slice(0, 12),
  };
}
