/** 1 common, 2 familiar, 3 rare, 4 accepted but never suggested. */
export type Tier = 1 | 2 | 3 | 4;

/** Words up to this tier are the ones worth learning: they count towards "points available". */
export const STUDY_TIER = 2;

export class Dictionary {
  readonly words: string[] = [];
  readonly tiers: Tier[] = [];
  /** Which letters each word uses, one bit per letter. */
  readonly masks: Int32Array;
  private index = new Map<string, number>();
  private anagramIndex?: Map<string, string[]>;
  /** The usual tier of each word the player has dropped. */
  private dropped = new Map<string, Tier>();

  /** `text` is public/words.txt; the format is described in scripts/build-words.mjs. */
  constructor(text: string) {
    let prev = '';
    for (const m of text.matchAll(/([A-Z])([a-z]*)([1-4]?)/g)) {
      const word = prev.slice(0, m[1].charCodeAt(0) - 65) + m[2];
      this.index.set(word, this.words.length);
      this.words.push(word);
      this.tiers.push((m[3] ? Number(m[3]) : 3) as Tier);
      prev = word;
    }
    this.masks = Int32Array.from(this.words, letterMask);
  }

  has(word: string): boolean {
    return this.index.has(word);
  }

  /** The word's tier, or 0 if it isn't a word. */
  tier(word: string): Tier | 0 {
    const i = this.index.get(word);
    return i === undefined ? 0 : this.tiers[i];
  }

  /** Sets the words the player doesn't count as worth learning. They still score, but are never asked for. */
  setDropped(words: readonly string[]): void {
    if (words.length === this.dropped.size && words.every((w) => this.dropped.has(w))) return;
    for (const [w, t] of this.dropped) this.tiers[this.index.get(w)!] = t;
    this.dropped.clear();
    for (const w of words) {
      const i = this.index.get(w);
      if (i === undefined || this.dropped.has(w)) continue;
      this.dropped.set(w, this.tiers[i]);
      this.tiers[i] = 4;
    }
    this.anagramIndex = undefined;
  }

  /** Worth learning: a real word that isn't obscure or crude. */
  isStudy(word: string): boolean {
    const t = this.tier(word);
    return t > 0 && t <= STUDY_TIER;
  }

  /** Other study words made of exactly the same letters. */
  anagrams(word: string): string[] {
    if (!this.anagramIndex) {
      this.anagramIndex = new Map();
      this.words.forEach((w, i) => {
        if (this.tiers[i] > STUDY_TIER) return;
        const key = sortLetters(w);
        const list = this.anagramIndex!.get(key);
        if (list) list.push(w);
        else this.anagramIndex!.set(key, [w]);
      });
    }
    return (this.anagramIndex.get(sortLetters(word)) ?? []).filter((w) => w !== word);
  }
}

export function letterMask(word: string): number {
  let m = 0;
  for (let i = 0; i < word.length; i++) m |= 1 << (word.charCodeAt(i) - 97);
  return m;
}

export const sortLetters = (w: string) => [...w].sort().join('');
