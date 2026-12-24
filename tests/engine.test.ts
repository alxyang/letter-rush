import { describe, expect, it } from 'vitest';
import { findPath, neighbours, solve, spell, type Board } from '../src/engine/board';
import { family, patternOf, relation } from '../src/engine/families';
import { randomBoard, seededBoard, toTiles } from '../src/engine/generate';
import { seeded } from '../src/engine/random';
import { points, POINT_PRESETS } from '../src/engine/score';
import { dict } from './helpers';

const board = (s: string): Board => ({ size: 4, tiles: s.split(' ') });

describe('dictionary', () => {
  it('knows words and how common they are', () => {
    expect(dict.words.length).toBeGreaterThan(200_000);
    expect(dict.tier('plate')).toBe(1);
    expect(dict.tier('zzz')).not.toBe(1);
    expect(dict.tier('qwert')).toBe(0);
    expect(dict.tier('fuck')).toBe(4);
  });
  it('unpacks to the same sorted list', () => {
    expect(dict.words).toEqual([...dict.words].sort());
    expect(new Set(dict.words).size).toBe(dict.words.length);
  });
  it('finds anagrams', () => expect(dict.anagrams('plate')).toEqual(expect.arrayContaining(['petal', 'pleat'])));
});

describe('board', () => {
  const b = board('p l a t x x e x qu i t x x x x x');
  it('traces words through touching tiles', () => {
    expect(spell(b, findPath(b, 'plate')!)).toBe('plate');
    expect(spell(b, findPath(b, 'quit')!)).toBe('quit');
    expect(findPath(b, 'plait')).toBeNull();
  });
  it('uses each tile once', () => expect(findPath(board('n o x x x x x x x x x x x x x x'), 'noon')).toBeNull());
  it('solves exactly the words that can be traced', () => {
    const rng = seeded(7);
    for (let i = 0; i < 5; i++) {
      const r = randomBoard(4, rng);
      const found = new Set(solve(r, dict).map((w) => w.word));
      const slow = dict.words.filter((w) => findPath(r, w));
      expect([...found]).toEqual(slow);
      for (const w of solve(r, dict)) {
        expect(new Set(w.path).size).toBe(w.path.length);
        w.path.slice(1).forEach((c, k) => expect(neighbours(4)[w.path[k]]).toContain(c));
      }
    }
  });
  it('plants the words it is given', () => {
    let hits = 0;
    for (let s = 0; s < 50; s++) {
      const r = seededBoard(4, ['stream', 'quit'], seeded(s));
      if (findPath(r, 'stream')) hits++;
      if (findPath(r, 'quit')) hits++;
    }
    expect(hits).toBeGreaterThan(90);
  });
  it('keeps q with its u', () => {
    expect(toTiles('quit')).toEqual(['qu', 'i', 't']);
    expect(toTiles('qat')).toBeNull();
  });
});

describe('families', () => {
  it('extends and rearranges', () => {
    expect(family('plate', dict)).toEqual(expect.arrayContaining(['plates', 'plated', 'petal']));
    expect(family('run', dict)).toEqual(expect.arrayContaining(['runs', 'running', 'runner']));
    expect(relation('plate', 'plated')).toBe('extension');
    expect(relation('tar', 'rat')).toBe('rearranged');
    expect(relation('plate', 'late')).toBeNull();
  });
  it('names the pattern', () => {
    expect(patternOf('plates', dict)).toBe('s');
    expect(patternOf('running', dict)).toBe('ing');
    expect(patternOf('later', dict)).toBe('er');
    expect(patternOf('carried', dict)).toBe('ed');
    expect(patternOf('glass', dict)).toBe('l5');
    expect(patternOf('cat', dict)).toBe('l3');
    expect(patternOf('orange', dict)).toBe('l6');
  });
});

it('scores by length', () => {
  const words = ['ab', 'cat', 'late', 'plate', 'plates', 'planets', 'planning', 'planetary', 'planetaria'];
  const by = (name: string) => words.map((w) => points(w, POINT_PRESETS.find((p) => p.name === name)!.table));
  expect(by('By length')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  expect(by('Tabletop')).toEqual([0, 1, 1, 2, 3, 5, 11, 11, 11]);
});
