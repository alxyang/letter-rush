import type { Board } from './board';
import { CORE } from './core';
import { type Rng, shuffle } from './random';
import type { Save } from './store';
import type { Dictionary } from './words';

/** Three or four letters that make more than one word: TEA, EAT, ATE. */
export interface FlipSet {
  /** A 2×2 board, where every tile touches every other, so any order can be swiped. "." is a gap. */
  board: Board;
  words: string[];
}

export const FLIP_SECONDS = 60;

/** Sets in the order to play them: the more valuable and the more often missed come sooner, with some chance. */
export function flipSets(dict: Dictionary, save: Save, rng: Rng): FlipSet[] {
  const done = new Set<string>();
  const sets: { words: string[]; order: number }[] = [];
  CORE.forEach((word, rank) => {
    if (word.length > 4 || done.has(word) || !dict.isStudy(word) || word.includes('q')) return;
    const words = [word, ...dict.anagrams(word)].sort();
    words.forEach((w) => done.add(w));
    if (words.length < 2) return;
    const misses = words.reduce((n, w) => n + (save.words[w]?.last?.endsWith('0') ? 1 : 0), 0);
    sets.push({ words, order: (rank / CORE.length + rng() * 1.2) / (1 + misses * 0.5) });
  });
  return sets
    .sort((a, b) => a.order - b.order)
    .map(({ words }) => {
      const letters = [...words[0], ...Array<string>(4 - words[0].length).fill('.')];
      let tiles = shuffle(letters, rng);
      // Read across, the tiles shouldn't already spell an answer.
      for (let i = 0; i < 20 && words.includes(tiles.join('').replace('.', '')); i++) tiles = shuffle(letters, rng);
      return { words, board: { size: 2, tiles } };
    });
}
