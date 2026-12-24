import { CORE_WORDS } from './core-words';
import type { Save, WordStat } from './store';

/** The 1,000 words worth most on the game's boards, best first. */
export const CORE = CORE_WORDS;
const set = new Set(CORE);
export const isCore = (word: string) => set.has(word);

export type CoreState = 'new' | 'learning' | 'learned';

/** Learned means found the last two times it was on a board. */
export function coreState(stat: WordStat | undefined): CoreState {
  if (!stat?.seen) return 'new';
  return stat.last?.endsWith('11') ? 'learned' : 'learning';
}

export function coreCount(save: Save): Record<CoreState, number> {
  const n = { new: 0, learning: 0, learned: 0 };
  for (const w of CORE) if (!save.dropped.includes(w)) n[coreState(save.words[w])]++;
  return n;
}
