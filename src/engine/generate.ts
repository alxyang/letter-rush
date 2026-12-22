import { type Board, neighbours, reach } from './board';
import { type Rng, pick, shuffle } from './random';

/**
 * How many of each tile are in the bag a board is drawn from. The weights follow how often letters
 * turn up in the common words of the list, evened out so rare letters still appear now and then.
 */
const BAG_COUNTS: Record<string, number> = {
  e: 13, a: 9, i: 8, o: 7, u: 4,
  s: 8, r: 8, t: 8, n: 7, l: 6, d: 5, c: 4, p: 4, m: 4, g: 3, h: 3, b: 3,
  y: 3, f: 2, w: 2, k: 2, v: 2, x: 1, j: 1, z: 1, qu: 1,
};
const BAG = Object.entries(BAG_COUNTS).flatMap(([t, n]) => Array<string>(n).fill(t));
const VOWEL = /[aeiou]/;

/** The tiles a word needs, or null if it can't be laid out (a q without a u). */
export function toTiles(word: string): string[] | null {
  const tiles: string[] = word.match(/qu|./g) ?? [];
  return tiles.includes('q') ? null : tiles;
}

/** A board from the bag, with a playable share of vowels. */
export function randomBoard(size: number, rng: Rng): Board {
  const cells = size * size;
  for (;;) {
    const tiles = shuffle(BAG, rng).slice(0, cells);
    const vowels = tiles.filter((t) => VOWEL.test(t)).length / cells;
    if (vowels >= 0.28 && vowels <= 0.5) return { size, tiles };
  }
}

/** Lays the words along random paths on a bag-drawn board. Words that don't fit are left out. */
export function seededBoard(size: number, words: readonly string[], rng: Rng): Board {
  const near = neighbours(size);
  const board = randomBoard(size, rng);
  const fixed = new Set<number>();
  for (const word of words) {
    const tiles = toTiles(word);
    if (!tiles) continue;
    for (let attempt = 0; attempt < 60; attempt++) {
      const path = [Math.floor(rng() * size * size)];
      const fits = (cell: number, k: number) => !path.slice(0, k).includes(cell) && (!fixed.has(cell) || board.tiles[cell] === tiles[k]);
      if (!fits(path[0], 0)) continue;
      while (path.length < tiles.length) {
        const options = near[path[path.length - 1]].filter((c) => fits(c, path.length));
        if (!options.length) break;
        path.push(pick(options, rng));
      }
      if (path.length < tiles.length) continue;
      path.forEach((c, k) => {
        board.tiles[c] = tiles[k];
        fixed.add(c);
      });
      break;
    }
  }
  return board;
}

/**
 * A board holding as many of the words as it can, for the drills. It starts from the letters the words need
 * and keeps swapping and changing tiles while that brings more of them within reach.
 */
export function packedBoard(size: number, words: readonly string[], rng: Rng, steps = 2500): Board {
  const cells = size * size;
  const need = new Map<string, number>();
  for (const w of words) {
    const own = new Map<string, number>();
    for (const t of toTiles(w) ?? []) own.set(t, (own.get(t) ?? 0) + 1);
    for (const [t, n] of own) need.set(t, Math.max(need.get(t) ?? 0, n));
  }
  const letters = [...need].flatMap(([t, n]) => Array<string>(n).fill(t));
  const tiles = shuffle(letters, rng).slice(0, cells);
  while (tiles.length < cells) tiles.push(pick(BAG, rng));
  const board: Board = { size, tiles: shuffle(tiles, rng) };

  const value = () =>
    words.reduce((sum, w) => {
      const r = reach(board, w);
      return sum + (r === w.length ? 2 : r / w.length);
    }, 0);
  const goal = words.length * 2;
  let now = value();
  for (let i = 0; i < steps && now < goal; i++) {
    const a = Math.floor(rng() * cells);
    const b = Math.floor(rng() * cells);
    const oldA = board.tiles[a];
    const oldB = board.tiles[b];
    if (rng() < 0.75) {
      if (oldA === oldB) continue;
      board.tiles[a] = oldB;
      board.tiles[b] = oldA;
    } else {
      board.tiles[a] = pick(letters, rng);
    }
    const after = value();
    const heat = 0.35 * (1 - i / steps);
    if (after >= now || rng() < Math.exp((after - now) / (heat + 1e-6))) now = after;
    else {
      board.tiles[a] = oldA;
      if (a !== b) board.tiles[b] = oldB;
    }
  }
  return board;
}
