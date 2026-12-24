import { describe, expect, it } from 'vitest';
import { findPath, solve, type Board } from '../src/engine/board';
import { areas, coach, longestGap } from '../src/engine/coach';
import { CORE, coreCount, coreState } from '../src/engine/core';
import { flipSets } from '../src/engine/flips';
import { analyse } from '../src/engine/insights';
import { seeded } from '../src/engine/random';
import { record, rescore, review, toChase } from '../src/engine/review';
import { points } from '../src/engine/score';
import { coreRound, type Round } from '../src/engine/rounds';
import { countWord, dropWord, emptySave, parseSave, type RoundLog, type RoundRecord } from '../src/engine/store';
import { dict } from './helpers';
import { rounds } from './player';

const board: Board = { size: 4, tiles: [...'platseerdinomaru'] };
const round: Round = { mode: 'rush', board, all: solve(board, dict), targets: [], seconds: 90 };
const log = (found: [string, number][], more: Partial<RoundLog> = {}): RoundLog => ({ tiles: board.tiles, minLength: 3, found: found.map(([w, t]) => [w, t, '']), wrong: [], ...more });
const past = (l: RoundLog): RoundRecord => ({ at: 0, score: 0, share: 0, words: l.found.length, letters: 0, seconds: 90, size: 4, patterns: {}, log: l });

describe('coaching', () => {
  const tips = (found: string[], l = log(found.map((w, i) => [w, i * 5]))) => {
    const r = review(round, found, emptySave());
    return coach(round, r.found, r.missed, l, 90, emptySave().settings.points, dict);
  };
  it('points at longer versions and rearrangements left behind', () => {
    const t = tips(['mine', 'deal', 'learn', 'ear', 'meal', 'plate', 'rate']);
    const stretch = t.find((x) => x.title === 'Stretch what you find')!;
    expect(stretch.drill).toBe('family');
    expect(stretch.text).toMatch(/MINED|MINER|DEALS|DEALER|LEARNED|PLATEN/);
    expect(t.length).toBeLessThanOrEqual(4);
  });
  it('only names words that were missed and are on the board', () => {
    const found = ['mine', 'late', 'ear', 'ten', 'sea', 'peel'];
    for (const t of tips(found))
      for (const w of t.text.match(/\b[A-Z]{3,}\b/g) ?? []) {
        expect(findPath(board, w.toLowerCase())).toBeTruthy();
        expect(found).not.toContain(w.toLowerCase());
      }
  });
  it('uses each word as an example once', () => {
    const named = tips(['mine', 'late', 'ear', 'ten', 'sea', 'peel', 'deal', 'rate']).flatMap((t) => t.text.match(/\b[A-Z]{3,}\b/g) ?? []);
    expect(named.length).toBeGreaterThan(4);
    expect(new Set(named).size).toBe(named.length);
  });
  it('notices getting stuck', () => {
    const l = log([['mine', 3], ['late', 10], ['ear', 40]]);
    expect(longestGap(l, 90)).toEqual({ from: 40, to: 90, length: 50 });
    expect(tips(['mine', 'late', 'ear'], l).at(-1)).toMatchObject({ title: 'When you got stuck' });
  });
  it('splits the board into quarters', () => {
    expect(areas(4)['top right']).toEqual([2, 3, 6, 7]);
    expect(areas(5)['bottom left']).toEqual([15, 16, 20, 21]);
  });
  it('has nothing to say when nothing was missed, or in a drill', () => {
    expect(coach({ ...round, mode: 'short' }, ['mine'], round.all, log([['mine', 3]]), 90, emptySave().settings.points, dict)).toEqual([]);
    expect(coach(round, ['mine'], [], log([['mine', 3]]), 90, emptySave().settings.points, dict)).toEqual([]);
  });
});

describe('weaknesses', () => {
  it('splits missed points by why, counting each word once', () => {
    const l = log([['mine', 5], ['late', 20], ['ear', 30]], { caught: [['rain', 0], ['treed', 3], ['mined', 0]] });
    const x = analyse(Array.from({ length: 6 }, () => past(l)), dict);
    const table = emptySave().settings.points;
    const missed = review(round, ['mine', 'late', 'ear'], emptySave()).missed.reduce((n, w) => n + points(w.word, table), 0);
    expect(Object.values(x.losses!).reduce((a, b) => a + b, 0)).toBeCloseTo(missed);
    expect(x.losses!.late).toBeCloseTo(2);
    expect(x.losses!.unknown).toBeCloseTo(3);
    expect(x.losses!.stretch).toBeGreaterThan(0);
    expect(x.losses!.flip).toBeGreaterThan(0);
    expect(x.losses!.short).toBeGreaterThan(0);
    expect(x.toLearn).toEqual(['treed']);
    expect(x.habits.find((h) => h.key === 'gap')).toEqual({ key: 'gap', now: 60, before: null });
    expect(x.habits.find((h) => h.key === 'spot')!.now).toBeCloseTo(2 / 3);
  });
  it('asks for the longer misses only, and leaves short ones out of how many were spotted', () => {
    expect(toChase([{ word: 'tea' }, { word: 'rain' }, { word: 'quit' }]).map((w) => w.word)).toEqual(['rain', 'quit']);
    const caught: [string, number][] = [['rain', 0], ['treed', 3], ['ten', 0], ['sea', 0]];
    const x = analyse(Array.from({ length: 6 }, () => past(log([['mine', 5], ['late', 20], ['ear', 30]], { caught }))), dict);
    expect(x.habits.find((h) => h.key === 'spot')!.now).toBeCloseTo(0.5);
  });
  it('forgets a word to learn once it is found', () => {
    const a = past(log([['mine', 5], ['late', 20], ['ear', 30]], { caught: [['treed', 3]] }));
    const b = past(log([['mine', 5], ['late', 20], ['treed', 30]]));
    expect(analyse([a, b], dict).toLearn).toEqual([]);
  });
  it('shows more lost to longer versions for a player who never tries endings', () => {
    const ending = (w: string) => /(s|ed|er|ing)$/.test(w);
    for (const seed of [300, 301, 302]) {
      const usual = analyse(rounds(15, seed), dict);
      const plain = analyse(rounds(15, seed, (w) => (ending(w) ? 0.2 : 1.25)), dict);
      const stretch = (x: typeof usual) => x.habits.find((h) => h.key === 'stretch')!.now;
      expect(stretch(plain)).toBeLessThan(stretch(usual));
      expect(plain.losses!.stretch).toBeGreaterThan(usual.losses!.stretch);
    }
  });
  it('compares now with before', () => {
    const x = analyse(rounds(30, 4), dict);
    expect(x.habits.find((h) => h.key === 'stretch')!.before).toBeGreaterThan(0);
    expect(analyse(rounds(4, 4), dict)).toMatchObject({ losses: null, habits: [] });
  });
});

describe('core words', () => {
  it('are a thousand different study words', () => {
    expect(new Set(CORE).size).toBe(1000);
    expect(CORE.filter((w) => !dict.isStudy(w))).toEqual([]);
  });
  it('are learned after two finds running, and unlearned by a miss', () => {
    const save = emptySave();
    const see = (hit: boolean) => (countWord(save, 'sea', hit), coreState(save.words.sea));
    expect(coreState(save.words.sea)).toBe('new');
    expect([true, true, false, true, true].map(see)).toEqual(['learning', 'learned', 'learning', 'learning', 'learned']);
    expect(coreCount(save)).toEqual({ new: 999, learning: 0, learned: 1 });
    dropWord(save, 'sea');
    expect(coreCount(save).learned).toBe(0);
  });
  it('fill the core drill, leaving out the learned ones', () => {
    const save = emptySave();
    for (const w of CORE.slice(0, 40)) for (let i = 0; i < 2; i++) countWord(save, w, true);
    for (let s = 1; s <= 12; s++) {
      const r = coreRound(dict, save, seeded(s));
      expect(r.targets.length).toBeGreaterThanOrEqual(10);
      for (const w of r.targets) {
        expect(findPath(r.board, w)).toBeTruthy();
        expect(CORE.indexOf(w)).toBeGreaterThanOrEqual(40);
      }
    }
  });
});

it('makes flips whose every answer can be swiped, and which don’t start out solved', () => {
  const sets = flipSets(dict, emptySave(), seeded(3));
  expect(sets.length).toBeGreaterThan(100);
  for (const s of sets) {
    expect(s.words.length).toBeGreaterThanOrEqual(2);
    for (const w of s.words) expect(findPath(s.board, w)).toBeTruthy();
    expect(s.words).not.toContain(s.board.tiles.join('').replace('.', ''));
  }
});

describe('older saves', () => {
  it('move from the old standard points to the new, and keep points someone chose', () => {
    const { flips: _, ...old } = emptySave();
    const read = (points: number[]) => parseSave(JSON.stringify({ ...old, settings: { ...old.settings, points, hintEvery: undefined } }))!;
    expect(read([1, 1, 2, 3, 5, 11]).settings.points).toEqual([1, 2, 3, 4, 5, 6, 1]);
    expect(read([1, 1, 2, 3, 5, 11, 0]).settings.points).toEqual([1, 1, 2, 3, 5, 11, 0]);
    expect(read([3, 4, 5, 6, 7, 8]).settings.points).toEqual([3, 4, 5, 6, 7, 8, 0]);
    expect(read([1, 1, 2, 3, 5, 11])).toMatchObject({ flips: [], settings: { hintEvery: 5 } });
  });
  it('have their logged rounds rescored', () => {
    const save = emptySave();
    const l = log([['mine', 5], ['plate', 20], ['ear', 30]]);
    record(round, review(round, ['mine', 'plate', 'ear'], save), 90, save, dict, l);
    const fresh = structuredClone(save.rounds[0]);
    expect(fresh.score).toBe(6);
    save.rounds = [{ ...past(l), score: 4, share: 0.5 }, { ...past(l), log: undefined, score: 4 }];
    expect(rescore(save, dict)).toBe(true);
    expect(rescore(save, dict)).toBe(false);
    expect(rescore(emptySave(), dict)).toBe(false);
    expect(save.rounds[0]).toMatchObject({ score: 6, share: fresh.share, table: '1,2,3,4,5,6,1' });
    expect(save.rounds[1].score).toBe(4);
  });
});
