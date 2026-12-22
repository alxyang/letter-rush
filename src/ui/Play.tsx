import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findPath, spell } from '../engine/board';
import type { Round } from '../engine/rounds';
import { points } from '../engine/score';
import type { Settings } from '../engine/store';
import type { Dictionary } from '../engine/words';
import { BoardView } from './BoardView';
import { MODES } from './modes';
import { play } from './sound';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface Note {
  text: string;
  kind: 'good' | 'bad' | 'again';
}

export function Play(p: {
  round: Round;
  dict: Dictionary;
  settings: Settings;
  onDone: (found: string[], seconds: number) => void;
  onQuit: () => void;
}) {
  const { round, dict, settings } = p;
  const { board, mode, targets } = round;
  const [stage, setStage] = useState<'ready' | 'on' | 'paused'>('ready');
  const [path, setPath] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<string[]>([]);
  const [note, setNote] = useState<Note | null>(null);
  const [hints, setHints] = useState<Record<string, number>>({});
  const [left, setLeft] = useState(round.seconds);
  const playable = useMemo(() => new Set(round.all.map((w) => w.word)), [round]);
  // Time already played, and when the clock last started.
  const played = useRef(0);
  const since = useRef(0);
  const over = useRef(false);
  const noteTimer = useRef(0);

  const elapsed = () => played.current + (since.current ? (performance.now() - since.current) / 1000 : 0);
  const finish = (words: string[]) => {
    if (over.current) return;
    over.current = true;
    play('end', settings.sound);
    p.onDone(words, round.seconds ? Math.min(elapsed(), round.seconds) : elapsed());
  };
  const go = () => {
    since.current = performance.now();
    setStage('on');
  };
  const pause = () => {
    if (!since.current) return;
    played.current = elapsed();
    since.current = 0;
    setPath([]);
    setTyped('');
    setStage('paused');
  };

  const foundNow = useRef(found);
  foundNow.current = found;
  useEffect(() => {
    if (stage !== 'on') return;
    let shown = -1;
    const tick = () => {
      const t = round.seconds ? Math.ceil(round.seconds - elapsed()) : Math.floor(elapsed());
      if (t !== shown) {
        shown = t;
        setLeft(Math.max(t, 0));
        if (round.seconds && t <= 5 && t > 0) play('tick', settings.sound);
      }
      if (round.seconds && t <= 0) finish(foundNow.current);
    };
    tick();
    const id = setInterval(tick, 100);
    const hide = () => document.hidden && pause();
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [stage]);

  const say = (n: Note) => {
    setNote(n);
    clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => {
      setNote(null);
      setPath((now) => (drawing.current ? now : []));
    }, 700);
    play(n.kind === 'good' ? (n.text.length > 8 ? 'great' : 'good') : 'bad', settings.sound);
  };

  const submit = (word: string) => {
    setTyped('');
    if (word.length < 2) return setPath([]);
    const W = word.toUpperCase();
    if (found.includes(word)) return say({ text: `${W}: already found`, kind: 'again' });
    if (word === round.base) return say({ text: `${W} is the starting word`, kind: 'again' });
    if (word.length < (mode === 'long' ? 6 : mode === 'rush' ? settings.minLength : 3)) return say({ text: `${W}: too short`, kind: 'bad' });
    if (mode === 'short' && word.length > 4) return say({ text: `${W}: too long for this drill`, kind: 'again' });
    if (!dict.has(word)) return say({ text: `${W}: not in the word list`, kind: 'bad' });
    if (!playable.has(word)) return say({ text: `${W}: not on this board`, kind: 'bad' });
    if (mode === 'family' && !targets.includes(word)) return say({ text: `${W}: a word, but not a relative`, kind: 'again' });
    const next = [...found, word];
    setFound(next);
    say({ text: `${W} +${points(word, settings.points)}`, kind: 'good' });
    navigator.vibrate?.(word.length > 5 ? [20, 40, 30] : 15);
    if (targets.length && targets.every((t) => next.includes(t))) setTimeout(() => finish(next), 650);
  };

  const drawing = useRef(false);
  const onPath = (next: number[], done: boolean) => {
    drawing.current = !done;
    setTyped('');
    if (!done && next.length > path.length) play('step', settings.sound);
    if (note) setNote(null);
    setPath(next);
    if (done) submit(spell(board, next));
  };

  // On a computer, words can be typed.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (stage !== 'on') return;
    if (e.key === 'Escape') return typed ? (setTyped(''), setPath([])) : pause();
    let next = typed;
    if (/^[a-z]$/i.test(e.key)) next += e.key.toLowerCase();
    else if (e.key === 'Backspace') next = next.slice(0, -1);
    else if (e.key === 'Enter' && typed) {
      e.preventDefault();
      return submit(typed);
    } else return;
    e.preventDefault();
    drawing.current = false;
    if (note) setNote(null);
    setTyped(next);
    // A lone Q is on its way to QU.
    setPath((next && findPath(board, next.endsWith('q') ? `${next}u` : next)) || []);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', f);
    return () => {
      removeEventListener('keydown', f);
      clearTimeout(noteTimer.current);
    };
  }, []);

  const score = found.reduce((n, w) => n + points(w, settings.points), 0);
  const slots = mode === 'family' || mode === 'long' || mode === 'comeback';
  const nextHint = targets.find((t) => !found.includes(t) && (hints[t] ?? 0) < t.length);
  const now = note?.text ?? (typed || spell(board, path)).toUpperCase();
  const hit = targets.filter((t) => found.includes(t)).length;

  return (
    <main class={`play m-${mode} ${slots ? 'with-slots' : ''}`}>
      <header>
        <button class="plain" onClick={stage === 'on' ? pause : p.onQuit}>{stage === 'on' ? 'Pause' : 'Leave'}</button>
        <time class={round.seconds && left <= 10 && stage === 'on' ? 'low' : ''} aria-label="Time">{clock(left)}</time>
        <p class="tally"><b>{score}</b> {score === 1 ? 'point' : 'points'}</p>
      </header>

      <div class="stage">
        <p class={`now ${note?.kind ?? ''}`} aria-live="polite">{now || (round.base ? <>Start from <b>{round.base.toUpperCase()}</b></> : stage === 'on' ? '\u00a0' : MODES[mode].name)}</p>
        <div class="frame">
          <BoardView
            board={stage === 'on' ? board : { size: board.size, tiles: board.tiles.map(() => '') }}
            path={path}
            onPath={stage === 'on' ? onPath : undefined}
            flash={note?.kind}
            label={stage === 'on' ? `Board: ${board.tiles.join(' ')}` : 'Hidden board'}
          />
          {stage !== 'on' && (
            <div class="cover">
              <p>{stage === 'paused' ? 'Paused. The letters are hidden until you carry on.' : MODES[mode].rule}</p>
              <button class="go" onClick={go}><b>{stage === 'paused' ? 'Carry on' : 'Go'}</b></button>
              {stage === 'paused' && <button class="plain" onClick={() => finish(found)}>End the round</button>}
            </div>
          )}
        </div>
      </div>

      <aside>
        {slots ? (
          <>
            <h2>{hit} of {targets.length} found</h2>
            <ul class="slots">
              {targets.map((t) => (
                <li key={t} class={found.includes(t) ? 'got' : ''} aria-label={found.includes(t) ? t : `${t.length} letters`}>
                  {[...t].map((c, i) => <i key={i}>{stage !== 'ready' && (found.includes(t) || i < (hints[t] ?? 0)) ? c.toUpperCase() : ''}</i>)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <h2>{mode === 'short' ? `${hit} of ${targets.length} common ones` : `${found.length} ${found.length === 1 ? 'word' : 'words'}`}</h2>
            <ul class="found">{[...found].reverse().map((w) => <li key={w}>{w}</li>)}</ul>
          </>
        )}
        <div class="row">
          {slots && (
            <button class="plain" disabled={stage !== 'on' || !nextHint} onClick={() => nextHint && setHints({ ...hints, [nextHint]: (hints[nextHint] ?? 0) + 1 })}>
              Give me a letter
            </button>
          )}
          <button class="plain" disabled={stage !== 'on'} onClick={() => finish(found)}>I’m done</button>
        </div>
        <p class="keys">You can also type words and press Enter.</p>
      </aside>
    </main>
  );
}
