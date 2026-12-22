/** Points for words of 3, 4, 5, 6, 7 and 8 or more letters. */
export type PointTable = [number, number, number, number, number, number];

export const POINT_PRESETS: { name: string; table: PointTable }[] = [
  { name: 'Standard', table: [1, 1, 2, 3, 5, 11] },
  { name: 'One per letter', table: [3, 4, 5, 6, 7, 8] },
  { name: 'Go long', table: [1, 2, 4, 7, 11, 16] },
];

export const points = (word: string, table: PointTable) =>
  word.length < 3 ? 0 : table[Math.min(word.length, 8) - 3];
