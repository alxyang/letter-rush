import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FLIP_SECONDS, type FlipSet } from '../engine/flips';
import type { Settings } from '../engine/store';
import { BoardView } from './BoardView';
import { MODES } from './modes';
import { play } from './sound';
import { type Note, useWordEntry } from './useWordEntry';

export interface FlipResult {
  words: string[];
  found: string[];
}

/** A minute of small letter sets, each to be turned into every word it makes. */
export function Flips(p: {
  sets: FlipSet[];
  settings: Settings;
  /** Most words found in a run before this one. */
  best: number;
  onDone: (results: FlipResult[]) => void;
  onAgain: () => void;
  onHome: () => void;
}) {
  const [stage, setStage] = useState<'ready' | 'on' | 'over'>('ready');
  const [at, setAt] = useState(0);
  const [found, setFound] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [left, setLeft] = useState(FLIP_SECONDS);
  const results = useRef<FlipResult[]>([]);
  const best = useMemo(() => p.best, []);
  const wait = useRef(0);
  const set = p.sets[at % p.sets.length];

  const bank = (words: string[]) => results.current.push({ words: set.words, found: words });
  const next = () => {
    entry.clear();
    setFound([]);
    setShown(false);
    setAt(at + 1);
  };
  const judge = (word: string): Note => {
    const W = word.toUpperCase();
    if (shown) return { text: W, kind: 'again' };
    if (found.includes(word)) return { text: `${W}: already found`, kind: 'again' };
    if (word.length < set.words[0].length) return { text: `${W}: use every letter`, kind: 'again' };
    if (!set.words.includes(word)) return { text: `${W}: not one of them`, kind: 'bad' };
    const now = [...found, word];
    setFound(now);
    if (now.length === set.words.length) {
      setShown(true);
      bank(now);
      wait.current = window.setTimeout(() => nextNow.current(), 450);
    }
    return { text: W, kind: 'good' };
  };
  const entry = useWordEntry({ board: set.board, active: stage === 'on', sound: p.settings.sound, judge });
  const nextNow = useRef(next);
  nextNow.current = next;

  const skip = () => {
    bank(found);
    setShown(true);
    wait.current = window.setTimeout(() => nextNow.current(), 1300);
  };
  const end = useRef(() => {});
  end.current = () => {
    clearTimeout(wait.current);
    // A set that was barely looked at when time ran out isn't held against anyone.
    if (!shown && found.length) bank(found);
    play('end', p.settings.sound);
    setStage('over');
    p.onDone(results.current);
  };

  useEffect(() => {
    if (stage !== 'on') return;
    let spent = 0;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      if (!document.hidden) spent += Math.min(1, (now - last) / 1000);
      last = now;
      setLeft(Math.max(0, Math.ceil(FLIP_SECONDS - spent)));
      if (spent >= FLIP_SECONDS) {
        clearInterval(id);
        end.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [stage]);
  useEffect(() => () => clearTimeout(wait.current), []);

  const total = results.current.reduce((n, r) => n + r.found.length, 0) + (shown || stage === 'over' ? 0 : found.length);

  if (stage === 'over') {
    const missed = results.current.filter((r) => r.found.length < r.words.length);
    const of = results.current.reduce((n, r) => n + r.words.length, 0);
    return (
      <main class="review flips-over m-flips">
        <header><button class="plain" onClick={p.onHome}>Home</button><h1>Flips</h1></header>
        <section class="result">
          <p class="big"><b>{total}</b> {total === 1 ? 'word' : 'words'}</p>
          <p>
            {of ? `You found ${total} of ${of} across ${results.current.length} ${results.current.length === 1 ? 'set' : 'sets'}.` : 'No sets this time.'}
            {best > 0 && (total > best ? ` That’s your best yet, up from ${best}.` : ` Your best is ${best}.`)}
          </p>
        </section>
        {missed.length > 0 && (
          <section class="words">
            <h2>The ones that got away</h2>
            <ul class="flip-list">
              {missed.map((r) => <li key={r.words[0]}>{r.words.map((w) => <span key={w} class={r.found.includes(w) ? 'got' : ''}>{w.toUpperCase()}</span>)}</li>)}
            </ul>
            <p class="aside">Bright words are the ones you missed.</p>
          </section>
        )}
        <footer><button class="go" onClick={p.onAgain}><b>Go again</b></button><button class="go second" onClick={p.onHome}><b>Home</b></button></footer>
      </main>
    );
  }

  const on = stage === 'on';
  return (
    <main class="play flips m-flips">
      <header>
        <button class="plain" onClick={on ? () => end.current() : p.onHome}>{on ? 'Finish' : 'Leave'}</button>
        <time class={left <= 10 ? 'low' : ''} aria-label="Time">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</time>
        <p class="tally"><b>{total}</b> found</p>
      </header>
      <div class="stage">
        <p class={`now ${entry.note?.kind ?? ''}`} aria-live="polite">{entry.text || (on ? <small>{set.words.length} words, every letter</small> : MODES.flips.name)}</p>
        <div class="frame">
          <BoardView
            board={on ? set.board : { size: 2, tiles: ['', '', '', ''] }}
            path={entry.path}
            onPath={on && !shown ? entry.onPath : undefined}
            flash={entry.note?.kind}
            label={on ? `Letters: ${set.board.tiles.filter((t) => t !== '.').join(' ')}` : 'Hidden letters'}
          />
          {!on && (
            <div class="cover">
              <p>{MODES.flips.rule}</p>
              <button class="go" onClick={() => setStage('on')}><b>Go</b></button>
            </div>
          )}
        </div>
      </div>
      <aside>
        <ul class="slots big-slots">
          {on && set.words.map((w) => {
            const got = found.includes(w);
            return <li key={w} class={got ? 'got' : ''}>{[...w].map((c, i) => <i key={i}>{got || shown ? c.toUpperCase() : ''}</i>)}</li>;
          })}
        </ul>
        <div class="row"><button class="plain" disabled={!on || shown} onClick={skip}>Show me and move on</button></div>
        <p class="keys">You can also type words and press Enter.</p>
      </aside>
    </main>
  );
}
