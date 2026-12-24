import type { Habit, Insights, Losses } from '../engine/insights';
import { coreCount } from '../engine/core';
import type { Save } from '../engine/store';

const LOSS_NAMES: [keyof Losses, string, string][] = [
  ['stretch', 'Longer versions of words you found', 'Connections'],
  ['flip', 'Same letters as words you found', 'Flips'],
  ['late', 'Words you knew but didn’t spot in time', 'Core 1,000'],
  ['unknown', 'Words you had to be given', 'Return trip'],
  ['short', 'Other three-letter words', 'Short hops'],
  ['rest', 'Everything else', ''],
];

const share = (n: number) => `${Math.round(n * 100)}%`;
const seconds = (n: number) => `${Math.round(n)}s`;
/** `down` marks the ones where less is better; `same` is the change too small to mention. */
const HABITS: Record<Habit['key'], { name: string; show: (n: number) => string; down?: boolean; same: number }> = {
  stretch: { name: 'Longer versions found, once you have the word', show: share, same: 0.04 },
  flip: { name: 'Rearrangements found, once you have the word', show: share, same: 0.04 },
  spot: { name: 'Leftover words you got without being given them', show: share, same: 0.05 },
  gap: { name: 'Longest gap without a word', show: seconds, down: true, same: 2 },
  wrong: { name: 'Tries that weren’t words', show: share, down: true, same: 0.03 },
};

function change(h: Habit): string {
  if (h.before === null) return '';
  const { same, down, show } = HABITS[h.key];
  const d = h.now - h.before;
  if (Math.abs(d) < same) return `about the same as before (${show(h.before)})`;
  return `${d < 0 === !!down ? 'better' : 'worse'} than before (${show(h.before)})`;
}

export function CoreProgress({ save }: { save: Save }) {
  const n = coreCount(save);
  const all = n.new + n.learning + n.learned || 1;
  return (
    <section>
      <h2>Core 1,000</h2>
      <p class="aside">The words worth most across thousands of boards. A word is learned once you’ve found it the last two times it came up.</p>
      <div class="core-bar" role="img" aria-label={`${n.learned} learned, ${n.learning} still learning, ${n.new} not met yet`}>
        <u style={{ width: `${(n.learned / all) * 100}%` }} /><u class="learning" style={{ width: `${(n.learning / all) * 100}%` }} />
      </div>
      <p><b>{n.learned}</b> learned, <b>{n.learning}</b> still learning, <b>{n.new}</b> not met yet</p>
    </section>
  );
}

/** Why points get missed, and whether each habit is improving. */
export function Weaknesses({ x }: { x: Insights }) {
  if (!x.losses)
    return (
      <section>
        <h2>Where your points go</h2>
        <p class="aside">After five rushes, this shows why you miss points: longer versions you didn’t try, words you didn’t flip, ones you knew but didn’t spot, and ones you didn’t know.</p>
      </section>
    );
  const losses = x.losses;
  const all = Object.values(losses).reduce((a, b) => a + b, 0) || 1;
  const chased = losses.late + losses.unknown > 0;
  return (
    <>
      <section>
        <h2>Where your points go</h2>
        <p class="aside">You leave about {Math.round(all)} points on the board in a rush. Here’s why, with the drill that helps.</p>
        <ul class="bars wide">
          {LOSS_NAMES.filter(([k]) => chased || (k !== 'late' && k !== 'unknown')).map(([k, name, drill]) => (
            <li key={k}>
              <span>{name}{drill && <small>{drill}</small>}</span>
              <i><u style={{ width: share(losses[k] / all) }} /></i>
              <b>{Math.round(losses[k])}</b>
            </li>
          ))}
        </ul>
        {!chased && <p class="aside">Chase the words left after a round and this will also tell apart the words you know from the ones you don’t.</p>}
      </section>
      {x.habits.length > 0 && (
        <section>
          <h2>Habits</h2>
          <p class="aside">Your last 15 rushes against the 15 before them.</p>
          <dl class="habits">
            {x.habits.map((h) => (
              <div key={h.key}><dt>{HABITS[h.key].name}{change(h) && <small>{change(h)}</small>}</dt><dd>{HABITS[h.key].show(h.now)}</dd></div>
            ))}
          </dl>
        </section>
      )}
      {x.toLearn.length > 0 && (
        <section>
          <h2>Words to learn</h2>
          <p class="aside">You needed the whole word for these, and haven’t found them since.</p>
          <p class="learn">{x.toLearn.map((w) => w.toUpperCase()).join('  ')}</p>
        </section>
      )}
    </>
  );
}
