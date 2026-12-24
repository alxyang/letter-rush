import type { Board } from '../engine/board';
import { coreCount } from '../engine/core';
import { comebacks, dueComebacks, type Save } from '../engine/store';
import { BoardView } from './BoardView';
import { type Drill, DRILLS, MODES } from './modes';

const SIGN: Board = { size: 4, tiles: [...'letturreshaniodg'] };
/** Spells LETTER, then RUSH. */
const LINE = [0, 1, 2, 3, 7, 6, 5, 4, 8, 9];

const clock = (s: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : 'no clock');

export function Home(p: {
  save: Save;
  ready: boolean;
  failed: boolean;
  kept: boolean;
  onRetry: () => void;
  onStart: (m: Drill) => void;
  onOpen: (v: 'progress' | 'settings') => void;
}) {
  const { settings, rounds } = p.save;
  const waiting = comebacks(p.save).length;
  const due = dueComebacks(p.save).length;
  const learned = coreCount(p.save).learned;
  const last = rounds.slice(-10);
  const share = last.reduce((n, r) => n + r.share, 0) / (last.length || 1);

  return (
    <main class="home">
      <section class="platform">
        <h1>Letter Rush</h1>
        <p class="lede">Swipe words against the clock, then practise the ones you missed.</p>
        <div class="sign"><BoardView board={SIGN} path={LINE} animate label="Letter Rush spelled out along a train line" /></div>
        <button class="go" disabled={!p.ready} onClick={() => p.onStart('rush')}>
          <b>{p.ready ? 'Start a rush' : p.failed ? 'Words didn’t load' : 'Loading words…'}</b>
          <span>{settings.size}×{settings.size} board, {clock(settings.seconds)}</span>
        </button>
        {p.failed && <button class="plain" onClick={p.onRetry}>Try loading the words again</button>}
        {!p.kept && <p class="warn">This browser isn’t saving your progress. It will be lost when you close the page.</p>}
      </section>

      <section class="stops">
        <h2>Drills</h2>
        <ol>
          {DRILLS.map((m) => {
            const empty = m === 'comeback' && !waiting;
            return (
              <li key={m} class={`m-${m}`}>
                <button disabled={!p.ready || empty} onClick={() => p.onStart(m)}>
                  <b>{MODES[m].name}</b>
                  <span>{empty ? 'Opens once you’ve missed a few words in a rush' : MODES[m].about}</span>
                  {m === 'core' && learned > 0 && <em>{learned} learned</em>}
                  {m === 'comeback' && waiting > 0 && <em>{due ? `${due} due` : `${waiting} waiting`}</em>}
                </button>
              </li>
            );
          })}
        </ol>
        <nav>
          <button onClick={() => p.onOpen('progress')}>
            <b>Progress</b>
            <span>{rounds.length ? `${Math.round(share * 100)}% of points found lately` : 'Nothing yet'}</span>
          </button>
          <button onClick={() => p.onOpen('settings')}>
            <b>Settings</b>
            <span>Board, clock and points</span>
          </button>
        </nav>
      </section>
    </main>
  );
}
