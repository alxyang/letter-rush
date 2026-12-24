import { useRef } from 'preact/hooks';
import { type Board, neighbours } from '../engine/board';

interface Props {
  board: Board;
  path: readonly number[];
  /** Set to let the player draw. Called with the path so far, and once more with `done` when it's finished. */
  onPath?: (path: number[], done: boolean) => void;
  /** Tiles to ring as a hint, joined in order. */
  hint?: readonly number[];
  /** How the last word went, for a moment after it. */
  flash?: 'good' | 'bad' | 'again' | null;
  /** Draws the line in, for showing where a word was. */
  animate?: boolean;
  label: string;
}

/** The tiles, with the line that joins them between the tiles and their letters. */
export function BoardView({ board, path, hint, onPath, flash, animate, label }: Props) {
  const { size, tiles } = board;
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; path: number[]; x: number; y: number; moved: boolean; start: number; closing: boolean } | null>(null);
  const near = neighbours(size);

  const at = (e: PointerEvent) => {
    const r = root.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size, y: ((e.clientY - r.top) / r.height) * size };
  };
  /** The tile at a point. `within` is how near its middle, so diagonals don't catch the corners of others. */
  const cellAt = (x: number, y: number, within: number) => {
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (c < 0 || r < 0 || c >= size || r >= size || tiles[r * size + c] === '.') return -1;
    return Math.hypot(x - c - 0.5, y - r - 0.5) <= within ? r * size + c : -1;
  };
  const visit = (cell: number) => {
    const d = drag.current!;
    if (cell < 0 || cell === d.path.at(-1)) return;
    // A swipe is a word of its own, even when it starts beside letters tapped earlier.
    if (!d.moved) d.path = [d.start];
    const p = d.path;
    if (cell === p.at(-2)) p.pop();
    else if (!p.includes(cell) && near[p.at(-1)!].includes(cell)) p.push(cell);
    else return;
    d.moved = true;
    onPath!([...p], false);
  };

  const down = (e: PointerEvent) => {
    if (!onPath || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const { x, y } = at(e);
    const cell = cellAt(x, y, 1);
    if (cell < 0) return;
    root.current!.setPointerCapture(e.pointerId);
    // Tapping letters one by one works too: a tap next to the last letter carries on from it.
    // Not while the last word's result is showing, though: that line is finished.
    const last = flash ? undefined : path.at(-1);
    const resumed = last !== undefined && (cell === last || (!path.includes(cell) && near[last].includes(cell)));
    const next = resumed ? (cell === last ? [...path] : [...path, cell]) : [cell];
    drag.current = { id: e.pointerId, path: next, x, y, moved: false, start: cell, closing: cell === last };
    onPath([...next], false);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const { x, y } = at(p);
      // Fill in between samples, so a fast swipe doesn't jump over a tile.
      const steps = Math.max(1, Math.ceil(Math.hypot(x - d.x, y - d.y) / 0.12));
      for (let i = 1; i <= steps; i++) visit(cellAt(d.x + ((x - d.x) * i) / steps, d.y + ((y - d.y) * i) / steps, 0.4));
      d.x = x;
      d.y = y;
    }
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.type === 'pointercancel') onPath!([], false);
    else if (d.moved || d.closing) onPath!(d.path, true);
  };

  const spot = (i: number) => `${(i % size) + 0.5},${Math.floor(i / size) + 0.5}`;
  const on = new Set(path);
  return (
    <div
      ref={root}
      class={`board n${size} ${flash ?? ''} ${onPath ? 'live' : ''}`}
      role="img"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div class="grid">{tiles.map((t, i) => <i key={i} class={t === '.' ? 'hole' : ''} />)}</div>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {hint && hint.length > 0 && (
          <g class="hint">
            <polyline points={hint.map(spot).join(' ')} />
            {hint.map((c) => <circle key={c} cx={(c % size) + 0.5} cy={Math.floor(c / size) + 0.5} r={0.36} />)}
          </g>
        )}
        {path.length > 0 && (
          <>
            <polyline key={animate ? path.join() : 'line'} class={animate ? 'line draw' : 'line'} pathLength={1} points={path.map(spot).join(' ')} />
            {path.map((c) => <circle key={c} cx={(c % size) + 0.5} cy={Math.floor(c / size) + 0.5} r={0.34} />)}
            <circle class="start" cx={(path[0] % size) + 0.5} cy={Math.floor(path[0] / size) + 0.5} r={0.37} />
          </>
        )}
      </svg>
      <div class="grid letters">
        {tiles.map((t, i) => <b key={i} class={on.has(i) ? 'on' : ''}>{t === 'qu' ? 'Qu' : t === '.' ? '' : t.toUpperCase()}</b>)}
      </div>
    </div>
  );
}
