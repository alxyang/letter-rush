import { readFileSync } from 'node:fs';
import { Dictionary } from '../src/engine/words';
export const dict = new Dictionary(readFileSync('public/words.txt', 'utf8'));
