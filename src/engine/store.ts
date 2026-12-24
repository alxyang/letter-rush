import { type Pattern } from './families';
import { type PointTable, POINT_PRESETS } from './score';

export interface Settings {
  size: 4 | 5;
  /** Seconds, 0 for no clock. */
  seconds: number;
  minLength: 3 | 4;
  points: PointTable;
  /** Slip a couple of due comebacks into ordinary rounds. */
  mixIn: boolean;
  /** Seconds between hints for the words left after a round. */
  hintEvery: number;
  sound: boolean;
}

/** What is remembered about a study word. `due` is set only while the word is a comeback. */
export interface WordStat {
  seen: number;
  found: number;
  /** Times found in a row since it became a comeback. */
  streak: number;
  /** The round number from which it should come back. */
  due?: number;
  /** The last few sightings, oldest first: 1 found, 0 missed. */
  last?: string;
}

/** Everything done in a rush, kept so old rounds can be looked at in new ways later. */
export interface RoundLog {
  tiles: string[];
  minLength: number;
  /** Each word found: the word, the second it was found, and its route (a base-36 digit per tile, empty if typed). */
  found: [string, number, string][];
  /** Each try that wasn't a word: what was spelled, and when. */
  wrong: [string, number][];
  /** Words found afterwards with no clock, and how much of each had been given away: 0 nothing, 1 a letter, 2 half, 3 all. */
  caught?: [string, number][];
}

export interface RoundRecord {
  at: number;
  score: number;
  /** Share of the study words' points found, 0 to 1. */
  share: number;
  words: number;
  letters: number;
  /** Seconds played. */
  seconds: number;
  size: number;
  /** Pattern: [found, on the board]. */
  patterns: Partial<Record<Pattern, [number, number]>>;
  /** The point table it was scored by. Missing on rounds from before that was kept. */
  table?: string;
  /** Missing on rounds played before logs were kept, and on the oldest ones. */
  log?: RoundLog;
}

export interface Save {
  version: 1;
  settings: Settings;
  /** Counts every round and drill; comebacks are scheduled by it. */
  turn: number;
  rounds: RoundRecord[];
  words: Record<string, WordStat>;
  /** Words the player doesn't count as real, never asked for again. */
  dropped: string[];
  /** Runs of the flips drill. */
  flips: FlipRecord[];
}

export interface FlipRecord {
  at: number;
  /** Sets finished, and words found of those shown. */
  sets: number;
  found: number;
  of: number;
}

export const DEFAULT_SETTINGS: Settings = {
  size: 4,
  seconds: 90,
  minLength: 3,
  points: [...POINT_PRESETS[0].table],
  mixIn: true,
  hintEvery: 5,
  sound: true,
};

const KEY = 'letter-rush:v1';
const MAX_ROUNDS = 1000;
/** Logs are the bulk of a save, so only recent rounds keep theirs. */
const MAX_LOGS = 300;

export const emptySave = (): Save => ({ version: 1, settings: { ...DEFAULT_SETTINGS }, turn: 0, rounds: [], words: {}, dropped: [], flips: [] });

/** The table every save started with before points went up with each letter. */
const OLD_DEFAULT = '1,1,2,3,5,11';

/** Tables saved before the last entry (letters past 8) was added have six. The old default moves to the new one. */
function readTable(t: unknown): PointTable {
  if (!Array.isArray(t) || t.length < 6 || t.join() === OLD_DEFAULT) return [...POINT_PRESETS[0].table];
  return [...t.map(Number), 0].slice(0, 7) as PointTable;
}

/** Reads a save from text, or null if it isn't one. */
export function parseSave(text: string): Save | null {
  try {
    const s = JSON.parse(text) as Partial<Save>;
    if (s?.version !== 1 || !Array.isArray(s.rounds) || typeof s.words !== 'object' || !s.words) return null;
    return {
      version: 1,
      settings: { ...DEFAULT_SETTINGS, ...s.settings, points: readTable(s.settings?.points) },
      turn: Number(s.turn) || 0,
      rounds: s.rounds,
      words: s.words,
      dropped: Array.isArray(s.dropped) ? s.dropped : [],
      flips: Array.isArray(s.flips) ? s.flips : [],
    };
  } catch {
    return null;
  }
}

export function load(): Save {
  try {
    return parseSave(localStorage.getItem(KEY) ?? '') ?? emptySave();
  } catch {
    return emptySave();
  }
}

/** False if the browser wouldn't keep it (private mode, storage full). */
export function persist(save: Save): boolean {
  if (save.rounds.length > MAX_ROUNDS) save.rounds.splice(0, save.rounds.length - MAX_ROUNDS);
  for (const r of save.rounds.slice(0, -MAX_LOGS)) delete r.log;
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

// ---- Comebacks: missed words that return until found three times running ----

/** Rounds to wait after the first and second find. A third find in a row retires the word. */
const WAITS = [2, 5];

export function addComeback(save: Save, word: string): void {
  const stat = (save.words[word] ??= { seen: 0, found: 0, streak: 0 });
  if (stat.due === undefined) {
    stat.streak = 0;
    stat.due = save.turn;
  }
}

/** Stops asking for a word, for good. */
export function dropWord(save: Save, word: string): void {
  if (!save.dropped.includes(word)) save.dropped.push(word);
  delete save.words[word];
}

export function dropComeback(save: Save, word: string): void {
  if (save.words[word]) delete save.words[word].due;
}

/** Counts one sighting of a study word that was on the board. */
export function countWord(save: Save, word: string, found: boolean): void {
  const stat = (save.words[word] ??= { seen: 0, found: 0, streak: 0 });
  stat.seen++;
  if (found) stat.found++;
  stat.last = ((stat.last ?? '') + (found ? '1' : '0')).slice(-5);
  if (stat.due === undefined) return;
  if (!found) {
    stat.streak = 0;
    stat.due = save.turn;
  } else if (stat.streak >= WAITS.length) {
    delete stat.due;
    stat.streak = 0;
  } else {
    stat.due = save.turn + WAITS[stat.streak];
    stat.streak++;
  }
}

export const comebacks = (save: Save) =>
  Object.entries(save.words)
    .filter(([, s]) => s.due !== undefined)
    .map(([word, s]) => ({ word, ...s, due: s.due! }))
    .sort((a, b) => a.due - b.due || a.word.localeCompare(b.word));

export const dueComebacks = (save: Save) => comebacks(save).filter((c) => c.due <= save.turn).map((c) => c.word);
