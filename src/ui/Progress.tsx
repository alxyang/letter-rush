import { useMemo, useState } from 'preact/hooks';
import { type Pattern, PATTERNS } from '../engine/families';
import { analyse } from '../engine/insights';
import { comebacks, type RoundRecord, type Save } from '../engine/store';
import type { Dictionary } from '../engine/words';
import { BlindSpots } from './BlindSpots';
import { Chart } from './Chart';
import { CoreProgress, Weaknesses } from './Weaknesses';

const MEASURES = {
  share: { name: 'Points found', of: (r: RoundRecord) => r.share * 100, show: (n: number) => `${Math.round(n)}%`, about: 'Share of the points available from words worth knowing' },
  pace: { name: 'Words a minute', of: (r: RoundRecord) => r.words / (r.seconds / 60), show: (n: number) => n.toFixed(1), about: 'Words found for each minute played' },
  length: { name: 'Word length', of: (r: RoundRecord) => (r.words ? r.letters / r.words : 0), show: (n: number) => n.toFixed(1), about: 'Average letters in the words you found' },
};
type Measure = keyof typeof MEASURES;
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / (n.length || 1);
const RECENT = 20;

export function Progress({ save, dict, onHome, onDrop }: { save: Save; dict: Dictionary | null; onHome: () => void; onDrop: (word: string) => void }) {
  const [measure, setMeasure] = useState<Measure>('share');
  const { rounds, turn } = save;
  const m = MEASURES[measure];
  const recent = rounds.slice(-RECENT);
  const x = useMemo(() => dict && analyse(rounds, dict, save.dropped, save.settings.points), [dict, rounds.length]);
  // Rounds from before logs were kept can't be rescored, so they only count when there are no others.
  const table = save.settings.points.join();
  const alike = rounds.filter((r) => r.table === table);

  const totals = new Map<Pattern, [number, number]>();
  for (const r of recent)
    for (const [k, [f, s]] of Object.entries(r.patterns) as [Pattern, [number, number]][]) {
      const t = totals.get(k) ?? [0, 0];
      totals.set(k, [t[0] + f, t[1] + s]);
    }
  const patterns = [...totals].filter(([, [, seen]]) => seen >= 5).map(([k, [f, s]]) => ({ k, f, s, rate: f / s })).sort((a, b) => a.rate - b.rate);
  const back = comebacks(save);
  const date = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <main class="progress">
      <header>
        <button class="plain" onClick={onHome}>Home</button>
        <h1>Progress</h1>
      </header>
      {rounds.length === 0 ? (
        <p class="empty">Play a rush and your results will show up here. Drills and replays aren’t counted in these figures.</p>
      ) : (
        <>
          <dl class="tiles">
            {(Object.keys(MEASURES) as Measure[]).map((k) => (
              <div key={k}><dt>{MEASURES[k].name}</dt><dd>{MEASURES[k].show(mean(rounds.slice(-10).map(MEASURES[k].of)))}</dd></div>
            ))}
            <div><dt>Best score</dt><dd>{Math.max(...(alike.length ? alike : rounds).map((r) => r.score))}</dd></div>
          </dl>
          <p class="aside">The first three are averages of your last {Math.min(10, rounds.length)} {rounds.length === 1 ? 'rush' : 'rushes'}.</p>

          <section>
            <div class="tabs" role="tablist">
              {(Object.keys(MEASURES) as Measure[]).map((k) => (
                <button key={k} role="tab" aria-selected={k === measure} onClick={() => setMeasure(k)}>{MEASURES[k].name}</button>
              ))}
            </div>
            <h2>{m.about}</h2>
            <Chart
              points={rounds.slice(-40).map((r, i, a) => ({ value: m.of(r), label: `Rush ${rounds.length - a.length + i + 1}, ${date(r.at)}` }))}
              show={m.show}
            />
            <details>
              <summary>See the numbers</summary>
              <table>
                <thead><tr><th>Date</th><th>Score</th><th>Points found</th><th>Words</th></tr></thead>
                <tbody>
                  {[...rounds].reverse().slice(0, 40).map((r) => (
                    <tr key={r.at}><td>{date(r.at)}</td><td>{r.score}</td><td>{Math.round(r.share * 100)}%</td><td>{r.words}</td></tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <CoreProgress save={save} />
          {x && <Weaknesses x={x} />}

          <section>
            <h2>What you find least</h2>
            <p class="aside">How many of each kind you found, over your last {recent.length} {recent.length === 1 ? 'rush' : 'rushes'}. Weakest first.</p>
            <ul class="bars">
              {patterns.map((x) => (
                <li key={x.k} title={`${x.f} of ${x.s} found`}>
                  <span>{PATTERNS[x.k]}</span>
                  <i><u style={{ width: `${x.rate * 100}%` }} /></i>
                  <b>{Math.round(x.rate * 100)}%</b>
                </li>
              ))}
            </ul>
          </section>

          {x && <BlindSpots x={x} />}
        </>
      )}

      {back.length > 0 && (
        <section>
          <h2>Words coming back</h2>
          <p class="aside">Each one retires after three finds in a row. Tap a word to drop it.</p>
          <ul class="list">
            {back.map((w) => (
              <li key={w.word}>
                <button aria-label={`Drop ${w.word}`} onClick={() => onDrop(w.word)}>
                  {w.word} <span>{w.streak}/3{w.due > turn ? `, in ${w.due - turn}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
