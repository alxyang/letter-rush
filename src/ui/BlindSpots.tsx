import { useMemo } from 'preact/hooks';
import { analyse, DIRECTIONS, type Direction, type Finding, MIN_ROUNDS, MIN_ROUNDS_PAIRS, type Start, type Turn } from '../engine/insights';
import type { Save } from '../engine/store';
import type { Dictionary } from '../engine/words';

const TURN_NAMES: Record<Turn, string> = {
  straight: 'Routes that run straight on',
  slight: 'Routes with gentle bends',
  square: 'Routes with right-angle turns',
  sharp: 'Routes that double back sharply',
};
const START_NAMES: Record<Start, string> = {
  corner: 'Words that start in a corner',
  edge: 'Words that start on an edge',
  middle: 'Words that start in the middle',
};
const directionName = (d: Direction) => `Routes going ${d.replace('-', ' and ')}`;
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** Habits in how words are found: which routes, places and letter pairs get overlooked. */
export function BlindSpots({ save, dict }: { save: Save; dict: Dictionary }) {
  const x = useMemo(() => analyse(save.rounds, dict, save.dropped), [save.rounds.length, dict, save.dropped.length]);
  const named = [
    ...x.directions.map((f) => ({ ...f, name: directionName(f.key) })),
    ...x.turns.map((f) => ({ ...f, name: TURN_NAMES[f.key] })),
    ...x.starts.map((f) => ({ ...f, name: START_NAMES[f.key] })),
  ];
  const weak = named.filter((f) => f.verdict === 'weak').sort((a, b) => a.z - b.z);
  const strong = named.filter((f) => f.verdict === 'strong').sort((a, b) => b.z - a.z);

  if (x.rounds < MIN_ROUNDS)
    return (
      <section>
        <h2>Blind spots</h2>
        <p class="aside">
          Every rush is now recorded, swipe by swipe, to find the directions, turns and letters you overlook.
          {x.rounds ? ` ${x.rounds} so far.` : ''} Play {MIN_ROUNDS - x.rounds} more for a first look. Habits get clear at around 25.
        </p>
      </section>
    );

  return (
    <section class="blind">
      <h2>Blind spots</h2>
      <p class="aside">
        From your last {x.rounds} rushes. Each kind of word is compared with how many you’d be expected to find, given its length, how common it is and how well that round went.
      </p>
      <div class="spots">
        <Compass directions={x.directions} />
        <div>
          {weak.length ? (
            <ul class="spot-list">
              {weak.map((f) => <li key={f.name}><b>{f.name}</b> You find {percent(1 - f.ratio)} fewer than expected.</li>)}
            </ul>
          ) : (
            <p>No direction, turn or starting place stands out as a weakness{x.rounds < 25 ? ' yet. It takes about 25 rushes to be fairly sure' : ''}.</p>
          )}
          {strong.length > 0 && <p class="aside">Your strengths: {strong.map((f) => `${f.name.toLowerCase()} (${percent(f.ratio - 1)} more than expected)`).join(', ')}.</p>}
        </div>
      </div>

      <h3>Letter pairs you overlook</h3>
      {x.pairs.length ? (
        <ul class="spot-list">
          {x.pairs.map((f) => (
            <li key={f.key}><b>{f.key.toUpperCase()}</b> You found {f.found} of {f.seen} words with it, {percent(1 - f.ratio)} fewer than expected. You missed {f.missed.map((w) => w.toUpperCase()).join(', ')}.</li>
          ))}
        </ul>
      ) : (
        <p class="aside">
          {x.rounds < MIN_ROUNDS_PAIRS
            ? `These need more games, because there are so many pairs. They can start to show after ${MIN_ROUNDS_PAIRS} rushes, and most need 50 or more.`
            : 'No pair stands out so far. Milder ones can take 50 to 100 rushes to show.'}
        </p>
      )}

      {x.pace && (
        <>
          <h3>When you find words</h3>
          <ul class="bars">
            {['First third of the clock', 'Middle third', 'Last third'].map((n, i) => (
              <li key={n}><span>{n}</span><i><u style={{ width: percent(x.pace![i]) }} /></i><b>{percent(x.pace![i])}</b></li>
            ))}
          </ul>
        </>
      )}
      {x.wrong > 0 && <p class="aside">{percent(x.wrong)} of your tries weren’t words.</p>}

      <details>
        <summary>See every figure</summary>
        <table>
          <thead><tr><th>Kind</th><th>Against expected</th></tr></thead>
          <tbody>{named.map((f) => <tr key={f.name}><td>{f.name}</td><td>{percent(f.ratio)}</td></tr>)}</tbody>
        </table>
        <p class="aside">100% is typical for you. Small differences are mostly luck, so only the clear ones are listed above.</p>
      </details>
    </section>
  );
}

/** Eight arrows from a tile, each as long as the share of expected words found that way. The ring is 100%. */
function Compass({ directions }: { directions: Finding<Direction>[] }) {
  const unit = 78;
  return (
    <svg class="compass" viewBox="-130 -130 260 260" role="img"
      aria-label={`Words found by direction, against expected: ${directions.map((f) => `${f.key} ${percent(f.ratio)}`).join(', ')}`}>
      <circle class="ring" r={unit} />
      {directions.map((f) => {
        const a = (DIRECTIONS.indexOf(f.key) * Math.PI) / 4;
        const end = unit * Math.min(1.35, Math.max(0.42, f.ratio));
        const at = (r: number, turn = 0) => `${(Math.cos(a + turn) * r).toFixed(1)},${(Math.sin(a + turn) * r).toFixed(1)}`;
        const label = Math.max(end, unit) + 20 + 9 * Math.abs(Math.cos(a));
        return (
          <g key={f.key} class={f.verdict ?? 'usual'}>
            <title>{`${directionName(f.key)}: ${percent(f.ratio)} of expected`}</title>
            <polyline points={`0,0 ${at(end - 8)}`} />
            <polygon points={`${at(end + 4)} ${at(end - 10, 9 / end)} ${at(end - 10, -9 / end)}`} />
            <text x={Math.cos(a) * label} y={Math.sin(a) * label + 5} text-anchor="middle">{percent(f.ratio)}</text>
          </g>
        );
      })}
      <rect x={-19} y={-19} width={38} height={38} rx={7} />
    </svg>
  );
}
