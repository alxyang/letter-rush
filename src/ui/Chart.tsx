import { useEffect, useRef, useState } from 'preact/hooks';

const H = 200;
const PAD = { top: 16, right: 16, bottom: 12, left: 44 };

/** One line over the rounds played, with the value at the pointer (or the arrow keys). */
export function Chart({ points, show }: { points: { value: number; label: string }[]; show: (n: number) => string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const raw = Math.max(...points.map((p) => p.value), 1);
  const unit = 10 ** Math.floor(Math.log10(raw));
  const top = [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * unit).find((k) => k >= raw)!;
  const x = (i: number) => PAD.left + (points.length < 2 ? 0.5 : i / (points.length - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const last = points.length - 1;
  const near = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(points.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, (at ?? last) + d)));
  };
  const dot = at !== null && at <= last ? at : last;

  return (
    <div class="chart" ref={box} tabIndex={0} role="img" aria-label={`Line chart. Latest: ${show(points[last].value)}.`}
      onPointerMove={near} onPointerDown={near} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
      <svg width={width} height={H} aria-hidden="true">
        {[0, top / 2, top].map((v) => (
          <g key={v}>
            <line class="rule" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
            <text x={PAD.left - 8} y={y(v) + 4} text-anchor="end">{show(v)}</text>
          </g>
        ))}
        {at !== null && <line class="cross" x1={x(dot)} x2={x(dot)} y1={PAD.top} y2={H - PAD.bottom} />}
        <polyline class="trend" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        <circle class="dot" cx={x(dot)} cy={y(points[dot].value)} r={5} />
      </svg>
      <p style={at !== null ? { left: `${Math.min(Math.max(x(dot), 80), width - 80)}px` } : { right: '8px', transform: 'none' }} class={at === null ? 'still' : ''}>
        <b>{show(points[dot].value)}</b> {points[dot].label}
      </p>
    </div>
  );
}
