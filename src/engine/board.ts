import type { Dictionary, Tier } from './words';
import { letterMask } from './words';

/** A square grid, row by row. A tile is one letter, or "qu". */
export interface Board {
  size: number;
  tiles: string[];
}

export interface BoardWord {
  word: string;
  tier: Tier;
  path: number[];
}

const neighbourCache = new Map<number, number[][]>();

/** For each cell, the cells it touches, corners included. */
export function neighbours(size: number): number[][] {
  let n = neighbourCache.get(size);
  if (!n) {
    n = Array.from({ length: size * size }, (_, i) => {
      const r = Math.floor(i / size);
      const c = i % size;
      const out: number[] = [];
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          const y = r + dr;
          const x = c + dc;
          if ((dr || dc) && y >= 0 && x >= 0 && y < size && x < size) out.push(y * size + x);
        }
      return out;
    });
    neighbourCache.set(size, n);
  }
  return n;
}

export const spell = (board: Board, path: readonly number[]) => path.map((i) => board.tiles[i]).join('');

/** A path that spells the word, or null. Each tile is used once. */
export function findPath(board: Board, word: string): number[] | null {
  const r = trace(board, word);
  return r.reached === word.length ? r.path : null;
}

/** How many of the word's letters can be traced from its start. Used to nudge a board towards a word. */
export const reach = (board: Board, word: string) => trace(board, word).reached;

function trace(board: Board, word: string): { reached: number; path: number[] } {
  const near = neighbours(board.size);
  const path: number[] = [];
  let used = 0;
  let reached = 0;
  const step = (cell: number, at: number): boolean => {
    const tile = board.tiles[cell];
    if (!word.startsWith(tile, at)) return false;
    used |= 1 << cell;
    path.push(cell);
    const next = at + tile.length;
    if (next > reached) reached = next;
    if (next === word.length) return true;
    for (const n of near[cell]) if (!(used & (1 << n)) && step(n, next)) return true;
    path.pop();
    used &= ~(1 << cell);
    return false;
  };
  for (let i = 0; i < board.tiles.length; i++) if (step(i, 0)) break;
  return { reached, path };
}

/** The word's only route, or null if it has none or more than one. */
export function onlyRoute(board: Board, word: string): number[] | null {
  const near = neighbours(board.size);
  const path: number[] = [];
  let only: number[] | null = null;
  let count = 0;
  const step = (cell: number, at: number): void => {
    const tile = board.tiles[cell];
    if (count > 1 || path.includes(cell) || !word.startsWith(tile, at)) return;
    path.push(cell);
    const next = at + tile.length;
    if (next === word.length) {
      count++;
      only = [...path];
    } else for (const n of near[cell]) step(n, next);
    path.pop();
  };
  for (let i = 0; i < board.tiles.length; i++) step(i, 0);
  return count === 1 ? only : null;
}

/** Every word on the board, in alphabetical order. */
export function solve(board: Board, dict: Dictionary, minLength = 3): BoardWord[] {
  const boardMask = letterMask(board.tiles.join(''));
  const near = neighbours(board.size);
  // Which letter pairs sit next to each other: throws out most words before any tracing.
  const pairs = new Uint8Array(26 * 26);
  board.tiles.forEach((tile, i) => {
    if (tile.length === 2) pairs[(tile.charCodeAt(0) - 97) * 26 + tile.charCodeAt(1) - 97] = 1;
    const last = tile.charCodeAt(tile.length - 1) - 97;
    for (const n of near[i]) pairs[last * 26 + board.tiles[n].charCodeAt(0) - 97] = 1;
  });
  const out: BoardWord[] = [];
  const { words, masks, tiers } = dict;
  next: for (let i = 0; i < words.length; i++) {
    if (masks[i] & ~boardMask) continue;
    const word = words[i];
    if (word.length < minLength) continue;
    for (let k = 1; k < word.length; k++)
      if (!pairs[(word.charCodeAt(k - 1) - 97) * 26 + word.charCodeAt(k) - 97]) continue next;
    const path = findPath(board, word);
    if (path) out.push({ word, tier: tiers[i], path });
  }
  return out;
}
