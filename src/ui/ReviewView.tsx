import { useEffect, useState } from 'preact/hooks';
import { findPath } from '../engine/board';
import type { Review } from '../engine/review';
import type { Round } from '../engine/rounds';
import { points } from '../engine/score';
import type { Save } from '../engine/store';
import { BoardView } from './BoardView';
import { MODES } from './modes';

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
  onToggle: (word: string) => void;
  onReplay: () => void;
  onNext: () => void;
  onHome: () => void;
}) {
  const { round, result: r, save } = p;
  const rush = round.mode === 'rush';
  const [shown, setShown] = useState<string | null>(r.missed[0]?.word ?? r.found[0] ?? null);
  const [tab, setTab] = useState<'missed' | 'found' | 'rare'>(r.missed.length ? 'missed' : 'found');
  const [all, setAll] = useState(false);
  useEffect(() => setAll(false), [tab]);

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
          {before !== undefined && ` Last time on this board: ${before}%.`}
        </p>
      </section>

      <section class="map">
        <BoardView board={round.board} path={(shown && findPath(round.board, shown)) || []} animate label={shown ? `Where ${shown} is on the board` : 'The board'} />
        <p class="shown">
          {shown && (
            <>
              <b>{shown.toUpperCase()}</b> <span>{points(shown, save.settings.points)} {points(shown, save.settings.points) === 1 ? 'pt' : 'pts'}</span>
              {!r.found.includes(shown) && tab !== 'rare' && !round.replay && (
                <button class="plain" aria-pressed={isComeback(shown)} onClick={() => p.onToggle(shown)}>
                  {isComeback(shown) ? 'Coming back' : 'Bring it back'}
                </button>
              )}
            </>
          )}
        </p>
      </section>

      <section class="words">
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
        {tab === 'missed' && r.missed.length > 0 && <p class="aside">Most useful first. Tap a word to see its route.</p>}
        {tab === 'rare' && <p class="aside">Obscure words that also count. They’re left out of your percentage.</p>}
        <ul class="list">
          {(all ? words : words.slice(0, FIRST)).map((w) => (
            <li key={w}>
              <button class={isComeback(w) ? 'back' : ''} aria-pressed={shown === w} onClick={() => setShown(w)}>
                {w} <span>{points(w, save.settings.points)}</span>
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
