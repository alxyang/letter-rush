import type { Mode } from '../engine/rounds';

export const MODES: Record<Mode, { name: string; about: string; rule: string }> = {
  rush: { name: 'Rush', about: 'A full board against the clock', rule: 'Find as many words as you can.' },
  family: { name: 'Connections', about: 'Stretch one word into its relatives', rule: 'Find the words made by extending or rearranging this one.' },
  short: { name: 'Short hops', about: 'Quick 3- and 4-letter words', rule: 'Only 3- and 4-letter words count.' },
  long: { name: 'Long haul', about: 'Hidden words of six letters or more', rule: 'Only words of six letters or more count.' },
  comeback: { name: 'Return trip', about: 'Words you missed, on new boards', rule: 'Words you missed before are hidden here.' },
};
export const DRILLS: Mode[] = ['family', 'short', 'long', 'comeback'];
