import { describe, expect, it } from 'vitest';
import { onlyRoute, type Board } from '../src/engine/board';
import { analyse, startOf } from '../src/engine/insights';
import { dict } from './helpers';
import { leftward, rounds } from './player';

const habits = (i: ReturnType<typeof analyse>) => [...i.directions, ...i.turns, ...i.starts, ...i.areas].filter((f) => f.verdict).map((f) => f.key);

describe('blind spots', () => {
  it('finds a word’s route only when there is just one', () => {
    const board: Board = { size: 4, tiles: [...'catxxxxxxxxxxxtt'] };
    expect(onlyRoute(board, 'cat')).toEqual([0, 1, 2]);
    expect(onlyRoute({ size: 4, tiles: [...'catxxtxxxxxxxxxx'] }, 'cat')).toBeNull();
    expect([0, 1, 5].map((c) => startOf(c, 4))).toEqual(['corner', 'edge', 'middle']);
  });
  it('says nothing about a player without any', () => {
    for (const seed of [1, 2, 3, 4]) {
      const i = analyse(rounds(50, seed), dict);
      expect(habits(i)).toEqual([]);
      expect(i.pairs).toEqual([]);
    }
  });
  it('says nothing from a handful of rounds, however lopsided', () => {
    expect(habits(analyse(rounds(9, 5, (_, r) => 1 - leftward(r)), dict))).toEqual([]);
  });
  it('catches a player who avoids going left', () => {
    const i = analyse(rounds(60, 6, (_, r) => 1 - 0.6 * leftward(r)), dict);
    const weak = i.directions.filter((f) => f.verdict === 'weak').map((f) => f.key);
    expect(weak.length).toBeGreaterThan(0);
    expect(weak.every((k) => k.includes('left'))).toBe(true);
  });
  it('catches an overlooked letter pair, with words missed', () => {
    const i = analyse(rounds(100, 7, (w) => (w.includes('ea') ? 0.4 : 1)), dict);
    const ea = i.pairs.find((f) => f.key === 'ea')!;
    expect(ea.ratio).toBeLessThan(0.7);
    expect(ea.missed.every((w) => w.includes('ea'))).toBe(true);
  });
  it('skips rounds played before logs were kept', () => {
    const old = rounds(12, 8).map(({ log: _, ...r }) => r);
    expect(analyse(old, dict)).toMatchObject({ rounds: 0, pairs: [], pace: null, habits: [], losses: null, toLearn: [] });
  });
});
