import { useEffect, useRef, useState } from 'preact/hooks';
import { type Board, findPath, spell } from '../engine/board';
import { play } from './sound';

export interface Note {
  text: string;
  kind: 'good' | 'bad' | 'again';
}

/** Entering words by swiping, tapping or typing, and showing for a moment how each one went. */
export function useWordEntry(p: {
  board: Board;
  active: boolean;
  sound: boolean;
  /** Decides on a finished word and says how it went. `route` is the tiles swiped or tapped, empty if it was typed. */
  judge: (word: string, route: number[]) => Note;
  /** Escape, when there is nothing typed to clear. */
  onEscape?: () => void;
}) {
  const [path, setPath] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState<Note | null>(null);
  const drawing = useRef(false);
  const timer = useRef(0);

  const clear = () => {
    setPath([]);
    setTyped('');
  };
  const submit = (word: string, route: number[]) => {
    setTyped('');
    if (word.length < 2) return setPath([]);
    const n = p.judge(word, route);
    setNote(n);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setNote(null);
      setPath((now) => (drawing.current ? now : []));
    }, 700);
    play(n.kind !== 'good' ? 'bad' : word.length > 4 ? 'great' : 'good', p.sound);
    if (n.kind === 'good') navigator.vibrate?.(word.length > 5 ? [20, 40, 30] : 15);
  };
  const onPath = (next: number[], done: boolean) => {
    drawing.current = !done;
    setTyped('');
    if (!done && next.length > path.length) play('step', p.sound);
    if (note) setNote(null);
    setPath(next);
    if (done) submit(spell(p.board, next), next);
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (!p.active || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') return typed ? clear() : p.onEscape?.();
    let next = typed;
    if (/^[a-z]$/i.test(e.key)) next += e.key.toLowerCase();
    else if (e.key === 'Backspace') next = next.slice(0, -1);
    else if (e.key === 'Enter' && typed) {
      e.preventDefault();
      return submit(typed, []);
    } else return;
    e.preventDefault();
    drawing.current = false;
    if (note) setNote(null);
    setTyped(next);
    // A lone Q is on its way to QU.
    setPath((next && findPath(p.board, next.endsWith('q') ? `${next}u` : next)) || []);
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', f);
    return () => {
      removeEventListener('keydown', f);
      clearTimeout(timer.current);
    };
  }, []);

  return { path, note, onPath, clear, text: note?.text ?? (typed || spell(p.board, path)).toUpperCase() };
}
