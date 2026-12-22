import { type Dictionary, sortLetters } from './words';

const VOWEL = /[aeiou]/;

/** Ways the word might be extended: endings, spelling changes and letters in front. Not all are words. */
export function extensions(word: string): string[] {
  const out = new Set<string>();
  const last = word.at(-1)!;
  for (const e of ['s', 'es', 'd', 'ed', 'r', 'er', 'rs', 'ers', 'ing', 'ings', 'y', 'ly', 'n', 'en', 'st', 'est']) out.add(word + e);
  if (last === 'e') for (const e of ['ing', 'ings', 'y', 'ion']) out.add(word.slice(0, -1) + e);
  if (last === 'y') for (const e of ['ies', 'ied', 'ier', 'iest', 'ily']) out.add(word.slice(0, -1) + e);
  if (!VOWEL.test(last) && VOWEL.test(word.at(-2) ?? ''))
    for (const e of ['ed', 'er', 'ers', 'ing', 'y']) out.add(word + last + e);
  for (const p of ['re', 'un', 'de', 'in']) out.add(p + word);
  for (const p of 'abcdefghilmnoprstuwy') out.add(p + word);
  return [...out];
}

/** Study words reached from this one by extending it or rearranging its letters. */
export function family(word: string, dict: Dictionary): string[] {
  return [...new Set([...extensions(word).filter((w) => dict.isStudy(w)), ...dict.anagrams(word)])];
}

/** How `other` could have been spotted from `word`, or null if they aren't related. */
export function relation(word: string, other: string): 'extension' | 'rearranged' | null {
  if (word === other) return null;
  if (word.length === other.length) return sortLetters(word) === sortLetters(other) ? 'rearranged' : null;
  return other.length > word.length && extensions(word).includes(other) ? 'extension' : null;
}

export const PATTERNS = {
  s: 'Ending in -S',
  ed: 'Ending in -ED',
  er: 'Ending in -ER',
  ing: 'Ending in -ING',
  y: 'Ending in -Y',
  re: 'Starting with RE- or UN-',
  l3: '3-letter words',
  l4: '4-letter words',
  l5: '5-letter words',
  l6: '6 letters or more',
} as const;
export type Pattern = keyof typeof PATTERNS;

/** The one pattern a word is counted under: how it was built if it was, else its length. */
export function patternOf(word: string, dict: Dictionary): Pattern {
  const stems = (n: number) => {
    const s = word.slice(0, -n);
    return [s, `${s}e`, `${s}y`, s.at(-1) === s.at(-2) ? s.slice(0, -1) : '', s.endsWith('i') ? `${s.slice(0, -1)}y` : ''];
  };
  const built = (n: number) => stems(n).some((s) => s.length >= 2 && dict.has(s));
  if (word.length >= 4) {
    if (word.endsWith('ing') && built(3)) return 'ing';
    if (word.endsWith('ed') && built(2)) return 'ed';
    if (word.endsWith('er') && built(2)) return 'er';
    if (/[^s]s$/.test(word) && (dict.has(word.slice(0, -1)) || (word.endsWith('es') && built(2)))) return 's';
    if (word.endsWith('y') && built(1)) return 'y';
    if (/^(re|un)/.test(word) && word.length >= 5 && dict.has(word.slice(2))) return 're';
  }
  return `l${Math.min(word.length, 6)}` as Pattern;
}
