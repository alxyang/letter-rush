import { useEffect, useState } from 'preact/hooks';
import { findPath } from '../engine/board';
import type { Tip } from '../engine/coach';
import { type Review, toChase } from '../engine/review';
import type { Round } from '../engine/rounds';
import { points } from '../engine/score';
import type { Save } from '../engine/store';
import { BoardView } from './BoardView';
import { type Drill, MODES } from './modes';

const FIRST = 15;
const list = (words: string[]) => {
  const w = words.map((x) => x.toUpperCase());
  return w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} or ${w.at(-1)}`;
};

export function ReviewView(p: {
  round: Round;
  result: Review;
  seconds: number;
  save: Save;
  /** The misses found afterwards, with no clock. */
  caught: string[];
  tips: Tip[];
  onDrill: (drill: Drill) => void;
  onToggle: (word: string) => void;
  onDrop: (word: string) => void;
  onReplay: () => void;
  onNext: () => void;
  onHome: () => void;
}) {
  const { round, save } = p;
  const kept = (w: string) => !save.dropped.includes(w);
  const r: Review = {
    ...p.result,
    missed: p.result.missed.filter((w) => kept(w.word)),
    added: p.result.added.filter(kept),
    clusters: p.result.clusters.map((c) => ({ ...c, missed: c.missed.filter(kept) })).filter((c) => c.missed.length),
  };
  const rush = round.mode === 'rush';
  const [shown, setShown] = useState<string | null>(r.missed[0]?.word ?? r.found[0] ?? null);
  const [tab, setTab] = useState<'missed' | 'found' | 'rare'>(r.missed.length ? 'missed' : 'found');
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [tab]);

  // Three-letter words weren't asked for after the round, so they're counted apart.
  const chased = toChase(r.missed);
  const got = chased.filter((w) => p.caught.includes(w.word)).length;
  const bonus = r.missed.filter((w) => p.caught.includes(w.word)).length - got;
  const longer = chased.length < r.missed.length ? 'longer word' : 'word';
  const caught = [
    got > 0 && (got === chased.length ? `every ${longer} you’d missed` : `${got} of the ${chased.length} ${longer}s you’d missed`),
    bonus > 0 && `${bonus} of three letters`,
  ].filter(Boolean);

  const pct = Math.round(r.share * 100);
  const perMinute = p.seconds >= 1 ? r.found.length / (p.seconds / 60) : 0;
  const words = tab === 'missed' ? r.missed.map((w) => w.word) : tab === 'found' ? r.found : r.missedRare.map((w) => w.word);
  const before = round.replay && Math.round(round.replay.share * 100);
  const isComeback = (w: string) => save.words[w]?.due !== undefined;

  const word = (w: string) => <button key={w} class="ref" onClick={() => setShown(w)}>{w.toUpperCase()}</button>;

  return (
    <main class={`review m-${round.mode}`}>
      <header>
        <button class="plain" onClick={p.onHome}>Home</button>
        <h1>{MODES[round.mode].name} review</h1>
      </header>

      <section class="result">
        <p class="big"><b>{rush ? r.score : `${r.studyFound}/${r.studyTotal}`}</b> {rush ? (r.score === 1 ? 'point' : 'points') : 'words found'}</p>
        <p>
          {rush
            ? `You found ${r.studyFound} of the ${r.studyTotal} words worth knowing here, ${pct}% of their points, at ${perMinute.toFixed(1)} words a minute.`
            : r.missed.length ? 'The ones you missed are below.' : 'You found every one.'}
          {caught.length > 0 && ` Then you caught ${caught.join(', and ')}.`}
          {before !== undefined && ` Last time on this board: ${before}%.`}
        </p>
      </section>

      <section class="map">
        <BoardView board={round.board} path={(shown && findPath(round.board, shown)) || []} animate label={shown ? `Where ${shown} is on the board` : 'The board'} />
        <p class="shown">
          {shown && (
            <>
              <b>{shown.toUpperCase()}</b> <span>{points(shown, save.settings.points)} {points(shown, save.settings.points) === 1 ? 'pt' : 'pts'}</span>
              {r.missed.some((w) => w.word === shown) && (
                <span class="acts">
                  <button class="plain" onClick={() => { p.onDrop(shown); setShown(r.missed.find((w) => w.word !== shown)?.word ?? null); }}>Not a word to me</button>
                  <button class="plain" aria-pressed={isComeback(shown)} onClick={() => p.onToggle(shown)}>
                    {isComeback(shown) ? 'Coming back' : 'Bring it back'}
                  </button>
                </span>
              )}
            </>
          )}
        </p>
      </section>

      <section class="words">
        {p.tips.length > 0 && (
          <div class="coach">
            <h2>Coaching</h2>
            <ul>
              {p.tips.map((t) => (
                <li key={t.title}>
                  <h3>{t.title}</h3>
                  <p>{t.text}</p>
                  {t.drill && <button class="plain" onClick={() => p.onDrill(t.drill!)}>Practise with {MODES[t.drill].name}</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {r.clusters.length > 0 && (
          <div class="nearly">
            <h2>Within reach</h2>
            {r.clusters.map((c) => (
              <p key={c.found}>
                {c.found === round.base ? 'From ' : 'You found '}<b>{c.found.toUpperCase()}</b>{c.found === round.base ? ' you missed ' : ' but not '}
                {c.missed.slice(0, 5).map((w, i, a) => [i ? (i === a.length - 1 ? ' or ' : ', ') : '', word(w)])}.
              </p>
            ))}
          </div>
        )}
        {r.added.length > 0 && !round.replay && (
          <p class="aside">{list(r.added).replace(/ or ([^ ]+)$/, ' and $1')} will come back on later boards until you’ve found {r.added.length === 1 ? 'it' : 'each'} three times running.</p>
        )}
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'missed'} onClick={() => setTab('missed')}>Missed {r.missed.length}</button>
          <button role="tab" aria-selected={tab === 'found'} onClick={() => setTab('found')}>Found {r.found.length}</button>
          {r.missedRare.length > 0 && <button role="tab" aria-selected={tab === 'rare'} onClick={() => setTab('rare')}>Rare {r.missedRare.length}</button>}
        </div>
        {tab === 'missed' && r.missed.length > 0 && <p class="aside">Most useful first. Tap a word to see its route.{p.caught.length > 0 && ' A tick means you caught it afterwards.'}</p>}
        {tab === 'rare' && <p class="aside">Obscure words that also count. They’re left out of your percentage.</p>}
        <ul class="list">
          {(all ? words : words.slice(0, FIRST)).map((w) => (
            <li key={w}>
              <button class={isComeback(w) ? 'back' : ''} aria-pressed={shown === w} onClick={() => setShown(w)}>
                {w} <span>{tab === 'missed' && p.caught.includes(w) ? '✓' : points(w, save.settings.points)}</span>
              </button>
            </li>
          ))}
        </ul>
        {words.length === 0 && <p class="aside">{tab === 'missed' ? 'Nothing missed.' : 'None this time.'}</p>}
        {!all && words.length > FIRST && <button class="plain" onClick={() => setAll(true)}>Show all {words.length}</button>}
      </section>

      <footer>
        <button class="go" onClick={p.onNext}><b>{rush ? 'New board' : 'Another one'}</b></button>
        <button class="go second" onClick={p.onReplay}><b>Replay this board</b></button>
      </footer>
    </main>
  );
}
