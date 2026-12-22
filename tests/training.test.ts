import { describe, expect, it } from 'vitest';
import { findPath, solve } from '../src/engine/board';
import { seeded } from '../src/engine/random';
import { hintLetters, record, review } from '../src/engine/review';
import { comebackRound, familyRound, longRound, rushRound, shortRound, type Round } from '../src/engine/rounds';
import { addComeback, comebacks, countWord, dropWord, dueComebacks, emptySave, parseSave } from '../src/engine/store';
import { dict } from './helpers';

describe('rounds', () => {
  const each = (make: (s: number) => Round | null, check: (r: Round) => void) => {
    for (let s = 1; s <= 25; s++) {
      const r = make(s)!;
      expect(r).toBeTruthy();
      for (const t of r.targets) expect(findPath(r.board, t)).toBeTruthy();
      check(r);
    }
  };
  it('rush boards are never duds', () =>
    each((s) => rushRound(dict, emptySave(), seeded(s)), (r) => expect(r.all.filter((w) => w.tier <= 2).length).toBeGreaterThanOrEqual(35)));
  it('family boards hold the word and at least five relatives', () =>
    each((s) => familyRound(dict, emptySave(), seeded(s)), (r) => {
      expect(findPath(r.board, r.base!)).toBeTruthy();
      expect(r.targets.length).toBeGreaterThanOrEqual(5);
    }));
  it('short boards hold plenty of common short words', () =>
    each((s) => shortRound(dict, emptySave(), seeded(s)), (r) => {
      expect(r.targets.length).toBeGreaterThanOrEqual(18);
      expect(r.all.every((w) => w.word.length <= 4)).toBe(true);
    }));
  it('long boards hold at least three long words', () =>
    each((s) => longRound(dict, emptySave(), seeded(s)), (r) => {
      expect(r.targets.length).toBeGreaterThanOrEqual(3);
      expect(r.targets.every((w) => w.length >= 6)).toBe(true);
    }));
  it('comeback boards hold the missed words', () => {
    expect(comebackRound(dict, emptySave(), seeded(1))).toBeNull();
    const save = emptySave();
    ['plates', 'garden', 'stone', 'rain'].forEach((w) => addComeback(save, w));
    let on = 0;
    each((s) => comebackRound(dict, save, seeded(s)), (r) => (on += r.targets.length));
    expect(on / 25).toBeGreaterThan(3.5);
  });
});

describe('review', () => {
  const board = { size: 4, tiles: [...'platseerdinomaru'] };
  const all = solve(board, dict);
  const round: Round = { mode: 'rush', board, all, targets: [], seconds: 90 };

  it('links misses to the words that should have led to them', () => {
    const r = review(round, ['mine', 'late'], emptySave());
    expect(r.score).toBe(2);
    const mine = r.clusters.find((c) => c.found === 'mine')!;
    expect(mine.missed).toEqual(expect.arrayContaining(['mined', 'miner']));
    expect(r.missed.map((w) => w.word)).not.toContain('mine');
    expect(r.added.length).toBe(6);
  });
  it('records a rush once, and never a replay', () => {
    const save = emptySave();
    const r = review(round, ['mine'], save);
    record({ ...round, replay: { score: 0, share: 0 } }, r, 60, save, dict);
    expect(save).toEqual(emptySave());
    record(round, r, 60, save, dict);
    expect(save.rounds).toHaveLength(1);
    expect(save.words.mine).toMatchObject({ seen: 1, found: 1 });
    const [found, seen] = Object.values(save.rounds[0].patterns).reduce(([a, b], [f, s]) => [a + f, b + s], [0, 0]);
    expect([found, seen]).toEqual([1, r.studyTotal]);
    expect(dueComebacks(save).sort()).toEqual([...r.added].sort());
  });
  it('never asks for a dropped word again', () => {
    const save = emptySave();
    expect(review(round, [], save).missed.map((w) => w.word)).toContain('mine');
    addComeback(save, 'mine');
    dropWord(save, 'mine');
    expect(comebacks(save)).toEqual([]);
    expect(review(round, [], save).missed.map((w) => w.word)).not.toContain('mine');
    expect(review(round, ['mine'], save).score).toBe(1);
    dict.setDropped(save.dropped);
    expect([dict.isStudy('mine'), dict.has('mine')]).toEqual([false, true]);
    dict.setDropped([]);
    expect(dict.tier('mine')).toBe(1);
  });
  it('gives away a word in three hints', () => {
    const steps = (w: string) => [1, 2, 3].map((s) => hintLetters(w, s));
    expect(steps('cat')).toEqual([1, 2, 3]);
    expect(steps('planets')).toEqual([1, 4, 7]);
    expect(steps('quit')).toEqual([2, 2, 4]);
  });
  it('stops adding comebacks once there are thirty', () => {
    const save = emptySave();
    dict.words.slice(5000, 5028).forEach((w) => addComeback(save, w));
    expect(review(round, [], save).added).toHaveLength(2);
  });
  it('judges a drill on its targets only', () => {
    const r = review({ ...round, mode: 'family', base: 'mine', targets: ['mined', 'miner'] }, ['mined'], emptySave());
    expect([r.studyFound, r.studyTotal]).toEqual([1, 2]);
    expect(r.clusters).toEqual([{ found: 'mine', missed: ['miner'] }]);
  });
});

describe('comebacks', () => {
  it('retire after three finds in a row, and start over on a miss', () => {
    const save = emptySave();
    addComeback(save, 'stone');
    const turn = (found: boolean) => {
      save.turn++;
      countWord(save, 'stone', found);
    };
    turn(true);
    expect(dueComebacks(save)).toEqual([]);
    save.turn += 1;
    turn(false);
    expect(dueComebacks(save)).toEqual(['stone']);
    turn(true);
    turn(true);
    turn(true);
    expect(comebacks(save)).toEqual([]);
  });
  it('reads back a save and refuses anything else', () => {
    const save = emptySave();
    addComeback(save, 'stone');
    expect(parseSave(JSON.stringify(save))).toEqual(save);
    const { dropped: _, ...older } = save;
    expect(parseSave(JSON.stringify(older))).toEqual(save);
    expect(parseSave('{"version":2}')).toBeNull();
    expect(parseSave('hello')).toBeNull();
  });
});
