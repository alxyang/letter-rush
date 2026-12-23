import { onlyRoute, solve } from '../src/engine/board';
import { randomBoard } from '../src/engine/generate';
import { seeded } from '../src/engine/random';
import type { RoundRecord } from '../src/engine/store';
import { dict } from './helpers';

/** A made-up player: finds short, common words more often, and `habit` scales the chance for a word and its route. */
export function rounds(count: number, seed: number, habit: (word: string, route: number[] | null) => number = () => 1): RoundRecord[] {
  const rng = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const board = randomBoard(4, rng);
    const form = 0.7 + rng() * 0.6;
    // Words with the same letters tend to be seen, or missed, together.
    const luck = new Map<string, number>();
    const found = solve(board, dict).filter((w) => {
      if (w.tier > 2) return false;
      const key = [...w.word].sort().join('').slice(0, 3);
      if (!luck.has(key)) luck.set(key, 0.6 + rng() * 0.8);
      const base = [0.5, 0.33, 0.18, 0.08][Math.min(w.word.length, 6) - 3] * (w.tier === 1 ? 1 : 0.35);
      return rng() < Math.min(0.95, base * form * luck.get(key)! * habit(w.word, onlyRoute(board, w.word)));
    });
    return {
      at: i, score: found.length, share: 0.3, words: found.length, letters: found.length * 4, seconds: 90, size: 4, patterns: {},
      log: { tiles: board.tiles, minLength: 3, found: found.map((w, k) => [w.word, Math.round((k / found.length) * 85), w.path.map((c) => c.toString(36)).join('')]), wrong: [['xyz', 9]] },
    };
  });
}
export const leftward = (route: number[] | null) =>
  route ? route.slice(1).filter((c, i) => (c % 4) < (route[i] % 4)).length / (route.length - 1) : 0;
