import { useEffect, useRef, useState } from 'preact/hooks';
import { type BoardWord, spell } from '../engine/board';
import { hintLetters, toChase } from '../engine/review';
import type { Round } from '../engine/rounds';
import type { Settings } from '../engine/store';
import { BoardView } from './BoardView';
import { play } from './sound';
import { type Note, useWordEntry } from './useWordEntry';

/** After a round: the same board with no clock, to find the longer words that were missed, with a hint every few seconds.
    Missed three-letter words are taken too, but aren't counted or hinted at. */
export function CatchUp(p: {
  round: Round;
  /** What the round came to, such as "24 points". */
  result: string;
  missed: BoardWord[];
  found: string[];
  settings: Settings;
  /** A word was found, after this much had been given away: 0 nothing, 1 a letter, 2 half, 3 all of it. */
  onCatch: (word: string, given: number) => void;
  onDrop: (word: string) => void;
  onDone: (caught: string[]) => void;
}) {
  const { round, missed, settings } = p;
  const [on, setOn] = useState(false);
  const [caught, setCaught] = useState<string[]>([]);
  const [dropped, setDropped] = useState<string[]>([]);
  /** The word being hinted at, and which hint it's on: 1, 2 or 3 (all of it). */
  const [hint, setHint] = useState<{ word: string; step: number } | null>(null);
  const over = useRef(false);

  const chase = toChase(missed);
  const short = missed.length - chase.length;
  const left = chase.filter((w) => !caught.includes(w.word) && !dropped.includes(w.word));
  const more = () => setHint((h) => (h ? { ...h, step: Math.min(3, h.step + 1) } : left[0] ? { word: left[0].word, step: 1 } : null));

  const moreNow = useRef(more);
  moreNow.current = more;
  useEffect(() => {
    if (!on || hint?.step === 3 || !left.length) return;
    let waited = 0;
    const id = setInterval(() => {
      if (!document.hidden) waited += 0.25;
      if (waited < settings.hintEvery) return;
      waited = 0;
      play('tick', settings.sound);
      moreNow.current();
    }, 250);
    return () => clearInterval(id);
  }, [on, hint, !left.length]);

  const finish = (words: string[]) => {
    if (over.current) return;
    over.current = true;
    p.onDone(words);
  };
  useEffect(() => {
    if (left.length) return;
    const id = setTimeout(() => finish(caught), 900);
    return () => clearTimeout(id);
  }, [left.length]);

  const judge = (word: string): Note => {
    const W = word.toUpperCase();
    if (caught.includes(word) || p.found.includes(word) || word === round.base) return { text: `${W}: already found`, kind: 'again' };
    if (!missed.some((w) => w.word === word) || dropped.includes(word))
      return round.all.some((w) => w.word === word) ? { text: `${W}: a word, but not on your list`, kind: 'again' } : { text: `${W}: not one of them`, kind: 'bad' };
    setCaught([...caught, word]);
    p.onCatch(word, hint?.word === word ? hint.step : 0);
    if (hint?.word === word) setHint(null);
    return { text: left.some((w) => w.word === word) ? `${W}, ${left.length - 1} left` : `${W}, a bonus`, kind: 'good' };
  };
  const entry = useWordEntry({ board: round.board, active: on, sound: settings.sound, judge });

  const drop = (word: string) => {
    setDropped([...dropped, word]);
    setHint(null);
    p.onDrop(word);
  };

  const target = hint && missed.find((w) => w.word === hint.word);
  const letters = target ? hintLetters(target.word, hint.step) : 0;
  const route = target ? target.path.filter((_, i) => spell(round.board, target.path.slice(0, i + 1)).length <= letters) : [];
  const lengths = [...new Set(chase.map((w) => w.word.length))].sort((a, b) => a - b);

  if (!on)
    return (
      <main class={`catchup-start m-${round.mode}`}>
        <h1>Round over</h1>
        <p class="big"><b>{left.length}</b> {left.length === 1 ? 'word' : 'words'} left</p>
        <p>You made {p.result}. Now see if you can get the ones you missed. There’s no clock, and you’ll get a hint every {settings.hintEvery} seconds.</p>
        {short > 0 && <p class="aside">{short === 1 ? 'One three-letter word isn’t' : `${short} three-letter words aren’t`} in the count. You can still find {short === 1 ? 'it' : 'them'}.</p>}
        <button class="go" onClick={() => setOn(true)}><b>{left.length === 1 ? 'Find the last one' : 'Find the rest'}</b></button>
        <button class="plain" onClick={() => finish([])}>See the review</button>
      </main>
    );

  return (
    <main class={`play catchup m-${round.mode}`}>
      <header>
        <button class="plain" onClick={() => finish(caught)}>Review</button>
        <p class="left" aria-live="polite"><b>{left.length}</b> left</p>
        <p class="tally"><b>{caught.length}</b> caught</p>
      </header>
      <div class="stage">
        <p class={`now ${entry.note?.kind ?? ''}`} aria-live="polite">
          {entry.text ||
            (target ? (
              <span class="slots" aria-label={`Hint: ${target.word.slice(0, letters)}, ${target.word.length} letters`}>
                {[...target.word].map((c, i) => <i key={i}>{i < letters ? c.toUpperCase() : ''}</i>)}
              </span>
            ) : <small>{left.length ? 'A hint is on its way' : 'That’s all of them!'}</small>)}
        </p>
        <div class="frame">
          <BoardView board={round.board} path={entry.path} hint={entry.path.length ? undefined : route} onPath={entry.onPath} flash={entry.note?.kind} label={`Board: ${round.board.tiles.join(' ')}`} />
        </div>
      </div>
      <aside>
        <ul class="lengths">
          {lengths.map((n) => {
            const k = left.filter((w) => w.word.length === n).length;
            return <li key={n} class={k ? '' : 'got'}>{n} letters: <b>{k}</b></li>;
          })}
        </ul>
        <ul class="found">{[...caught].reverse().map((w) => <li key={w}>{w}</li>)}</ul>
        <div class="row">
          <button class="plain" disabled={!left.length || hint?.step === 3} onClick={more}>Hint now</button>
          {hint?.step === 3 && <button class="plain" onClick={() => drop(hint.word)}>Not a word to me</button>}
        </div>
        <p class="keys">You can also type words and press Enter.</p>
      </aside>
    </main>
  );
}
