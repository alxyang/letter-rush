import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { record, review, type Review } from '../engine/review';
import { makeRound, type Mode, type Round } from '../engine/rounds';
import { addComeback, dropComeback, load, persist, type Save } from '../engine/store';
import { Dictionary } from '../engine/words';
import { Home } from './Home';
import { Play } from './Play';
import { Progress } from './Progress';
import { ReviewView } from './ReviewView';
import { SettingsView } from './SettingsView';

type View =
  | { at: 'home' | 'progress' | 'settings' }
  | { at: 'play'; round: Round; key: number }
  | { at: 'review'; round: Round; result: Review; seconds: number };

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
      .then((t) => setDict(new Dictionary(t)))
      .catch(() => setFailed(true));
  };
  useEffect(fetchWords, []);
  useEffect(() => scrollTo(0, 0), [view]);

  const change = (edit: (s: Save) => void) => {
    edit(save);
    setKept(persist(save));
    redraw((n) => n + 1);
  };
  const start = (mode: Mode) => {
    const round = dict && makeRound(mode, dict, save, Math.random);
    setView(round ? { at: 'play', round, key: ++plays.current } : { at: 'home' });
  };
  const finish = (round: Round, found: string[], seconds: number) => {
    const result = review(round, found, save);
    change((s) => record(round, result, seconds, s, dict!));
    setView({ at: 'review', round, result, seconds });
  };
  const home = () => setView({ at: 'home' });

  switch (view.at) {
    case 'play':
      return <Play key={view.key} round={view.round} dict={dict!} settings={save.settings} onDone={(f, s) => finish(view.round, f, s)} onQuit={home} />;
    case 'review':
      return (
        <ReviewView
          round={view.round}
          result={view.result}
          seconds={view.seconds}
          save={save}
          onToggle={(w) => change((s) => (s.words[w]?.due === undefined ? addComeback(s, w) : dropComeback(s, w)))}
          onReplay={() =>
            setView({ at: 'play', key: ++plays.current, round: { ...view.round, replay: { score: view.result.score, share: view.result.share } } })
          }
          onNext={() => start(view.round.mode)}
          onHome={home}
        />
      );
    case 'progress':
      return <Progress save={save} onHome={home} onDrop={(w) => change((s) => dropComeback(s, w))} />;
    case 'settings':
      return <SettingsView save={save} change={change} onHome={home} />;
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
