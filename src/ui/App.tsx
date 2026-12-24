import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { coach, type Tip } from '../engine/coach';
import { type FlipSet, flipSets } from '../engine/flips';
import { MAX_COMEBACKS, record, rescore, review, type Review, toChase } from '../engine/review';
import { makeRound, type Round } from '../engine/rounds';
import { addComeback, comebacks, dropComeback, dropWord, load, persist, type RoundLog, type Save } from '../engine/store';
import { Dictionary } from '../engine/words';
import { CatchUp } from './CatchUp';
import { type FlipResult, Flips } from './Flips';
import { Home } from './Home';
import type { Drill } from './modes';
import { Play } from './Play';
import { Progress } from './Progress';
import { ReviewView } from './ReviewView';
import { SettingsView } from './SettingsView';

type View =
  | { at: 'home' | 'progress' | 'settings' }
  | { at: 'play'; round: Round; key: number }
  | { at: 'flips'; sets: FlipSet[]; key: number }
  | { at: 'catchup'; round: Round; result: Review; seconds: number; tips: Tip[] }
  | { at: 'review'; round: Round; result: Review; seconds: number; tips: Tip[]; caught: string[] };

export function App() {
  const save = useMemo(load, []);
  const [, redraw] = useState(0);
  const [dict, setDict] = useState<Dictionary | null>(null);
  const [failed, setFailed] = useState(false);
  const [kept, setKept] = useState(true);
  const [view, setView] = useState<View>({ at: 'home' });
  const plays = useRef(0);

  const fetchWords = () => {
    setFailed(false);
    fetch('./words.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((t) => {
        const d = new Dictionary(t);
        d.setDropped(save.dropped);
        // Only written if something changed, so a save that couldn't be read isn't replaced by an empty one.
        if (rescore(save, d)) setKept(persist(save));
        setDict(d);
      })
      .catch(() => setFailed(true));
  };
  useEffect(fetchWords, []);
  useEffect(() => scrollTo(0, 0), [view]);

  const change = (edit: (s: Save) => void) => {
    edit(save);
    dict?.setDropped(save.dropped);
    setKept(persist(save));
    redraw((n) => n + 1);
  };
  const start = (mode: Drill) => {
    if (mode === 'flips') return setView({ at: 'flips', sets: flipSets(dict!, save, Math.random), key: ++plays.current });
    const round = dict && makeRound(mode, dict, save, Math.random);
    setView(round ? { at: 'play', round, key: ++plays.current } : { at: 'home' });
  };
  const finish = (round: Round, found: string[], seconds: number, log: RoundLog) => {
    const result = review(round, found, save);
    const tips = coach(round, result.found, result.missed, log, seconds, save.settings.points, dict!);
    change((s) => record(round, result, seconds, s, dict!, log));
    setView(toChase(result.missed).length ? { at: 'catchup', round, result, seconds, tips } : { at: 'review', round, result, seconds, tips, caught: [] });
  };
  const caughtOne = (round: Round, word: string, given: number) => {
    const log = round.mode === 'rush' && !round.replay && save.rounds.at(-1)?.log;
    if (log) change(() => (log.caught ??= []).push([word, given]));
  };
  const flipped = (results: FlipResult[]) =>
    change((s) => {
      const found = results.reduce((n, r) => n + r.found.length, 0);
      const of = results.reduce((n, r) => n + r.words.length, 0);
      if (!of) return;
      s.flips = [...s.flips, { at: Date.now(), sets: results.filter((r) => r.found.length === r.words.length).length, found, of }].slice(-200);
      const missed = results.flatMap((r) => r.words.filter((w) => !r.found.includes(w) && dict!.tier(w) === 1));
      for (const w of missed.slice(0, Math.min(6, Math.max(0, MAX_COMEBACKS - comebacks(s).length)))) addComeback(s, w);
    });
  const home = () => setView({ at: 'home' });

  switch (view.at) {
    case 'play':
      return <Play key={view.key} round={view.round} dict={dict!} settings={save.settings} onDone={(f, s, log) => finish(view.round, f, s, log)} onQuit={home} />;
    case 'flips':
      return <Flips key={view.key} sets={view.sets} settings={save.settings} best={Math.max(0, ...save.flips.map((f) => f.found))} onDone={flipped} onAgain={() => start('flips')} onHome={home} />;
    case 'catchup': {
      const { round, result, seconds, tips } = view;
      return (
        <CatchUp
          round={round}
          result={round.mode === 'rush' ? `${result.score} ${result.score === 1 ? 'point' : 'points'}` : `${result.studyFound} of ${result.studyTotal}`}
          missed={result.missed}
          found={result.found}
          settings={save.settings}
          onCatch={(w, given) => caughtOne(round, w, given)}
          onDrop={(w) => change((s) => dropWord(s, w))}
          onDone={(caught) => setView({ at: 'review', round, result, seconds, tips, caught })}
        />
      );
    }
    case 'review':
      return (
        <ReviewView
          round={view.round}
          result={view.result}
          seconds={view.seconds}
          caught={view.caught}
          tips={view.tips}
          onDrill={start}
          save={save}
          onToggle={(w) => change((s) => (s.words[w]?.due === undefined ? addComeback(s, w) : dropComeback(s, w)))}
          onDrop={(w) => change((s) => dropWord(s, w))}
          onReplay={() =>
            setView({ at: 'play', key: ++plays.current, round: { ...view.round, replay: { score: view.result.score, share: view.result.share } } })
          }
          onNext={() => start(view.round.mode)}
          onHome={home}
        />
      );
    case 'progress':
      return <Progress save={save} dict={dict} onHome={home} onDrop={(w) => change((s) => dropComeback(s, w))} />;
    case 'settings':
      return <SettingsView save={save} change={change} onHome={() => { change((s) => { if (dict) rescore(s, dict); }); home(); }} />;
    default:
      return (
        <Home
          save={save}
          ready={!!dict}
          failed={failed}
          kept={kept}
          onRetry={fetchWords}
          onStart={start}
          onOpen={(at) => setView({ at })}
        />
      );
  }
}
