/** Points for words of 3, 4, 5, 6, 7 and 8 letters, then for each letter past 8. */
export type PointTable = [number, number, number, number, number, number, number];

export const POINT_PRESETS: { name: string; about: string; table: PointTable }[] = [
  { name: 'By length', about: '1 for three letters, and 1 more for each extra letter', table: [1, 2, 3, 4, 5, 6, 1] },
  { name: 'Tabletop', about: 'Three and four letters both score 1, and eight or more score 11', table: [1, 1, 2, 3, 5, 11, 0] },
  { name: 'Go long', about: 'Long words are worth far more', table: [1, 2, 4, 7, 11, 16, 5] },
];

export const points = (word: string, table: PointTable) =>
  word.length < 3 ? 0 : table[Math.min(word.length, 8) - 3] + Math.max(0, word.length - 8) * table[6];
