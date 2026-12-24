import type { Mode } from '../engine/rounds';

export type Drill = Mode | 'flips';

export const MODES: Record<Drill, { name: string; about: string; rule: string }> = {
  rush: { name: 'Rush', about: 'A full board against the clock', rule: 'Find as many words as you can.' },
  core: { name: 'Core 1,000', about: 'The words that turn up most', rule: 'These words come up again and again. Learn to see them.' },
  flips: { name: 'Flips', about: 'Same letters, different words, fast', rule: 'Use every letter. Find each word they make, then the next set comes up.' },
  family: { name: 'Connections', about: 'Stretch one word into its relatives', rule: 'Find the words made by extending or rearranging this one.' },
  short: { name: 'Short hops', about: 'Quick 3- and 4-letter words', rule: 'Only 3- and 4-letter words count.' },
  long: { name: 'Long haul', about: 'Hidden words of six letters or more', rule: 'Only words of six letters or more count.' },
  comeback: { name: 'Return trip', about: 'Words you missed, on new boards', rule: 'Words you missed before are hidden here.' },
};
export const DRILLS: Drill[] = ['core', 'flips', 'family', 'short', 'long', 'comeback'];
