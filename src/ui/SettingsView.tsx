import { useState } from 'preact/hooks';
import { POINT_PRESETS, type PointTable } from '../engine/score';
import { emptySave, parseSave, type Save, type Settings } from '../engine/store';

const LENGTHS = ['3 letters', '4 letters', '5 letters', '6 letters', '7 letters', '8 letters', 'Each extra'];

function Choice<T extends string | number>(p: { name: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <fieldset>
      <legend>{p.name}</legend>
      <div class="pick">
        {p.options.map(([v, label]) => (
          <button key={String(v)} aria-pressed={v === p.value} onClick={() => p.onPick(v)}>{label}</button>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsView({ save, change, onHome }: { save: Save; change: (f: (s: Save) => void) => void; onHome: () => void }) {
  const s = save.settings;
  const set = (part: Partial<Settings>) => change((x) => Object.assign(x.settings, part));
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [sure, setSure] = useState(false);
  const preset = POINT_PRESETS.find((x) => x.table.join() === s.points.join())?.name ?? 'custom';

  const copy = () => {
    const backup = JSON.stringify(save);
    (navigator.clipboard?.writeText(backup) ?? Promise.reject(new Error('no clipboard'))).then(
      () => setMessage('Backup copied. Paste it somewhere safe.'),
      () => {
        setText(backup);
        setMessage('Copying was blocked, so the backup is in the box below.');
      },
    );
  };
  const restore = () => {
    const next = parseSave(text);
    if (!next) return setMessage('That isn’t a Letter Rush backup.');
    change((x) => Object.assign(x, next));
    setText('');
    setMessage(`Restored ${next.rounds.length} rounds.`);
  };

  return (
    <main class="settings">
      <header>
        <button class="plain" onClick={onHome}>Home</button>
        <h1>Settings</h1>
      </header>
      <p class="aside">These shape a rush, so you can train for the rules you play by. Drills keep their own board and clock.</p>
      <Choice name="Board" value={s.size} options={[[4, '4×4'], [5, '5×5']]} onPick={(size) => set({ size })} />
      <Choice name="Clock" value={s.seconds} options={[[60, '1:00'], [90, '1:30'], [120, '2:00'], [180, '3:00'], [0, 'None']]} onPick={(seconds) => set({ seconds })} />
      <Choice name="Shortest word" value={s.minLength} options={[[3, '3 letters'], [4, '4 letters']]} onPick={(minLength) => set({ minLength })} />
      <Choice name="Points" value={preset} options={POINT_PRESETS.map((x) => [x.name, x.name] as [string, string])}
        onPick={(n) => set({ points: [...POINT_PRESETS.find((x) => x.name === n)!.table] })} />
      <p class="aside about">{POINT_PRESETS.find((x) => x.name === preset)?.about ?? 'Your own values'}. Changing points rescores your recorded rushes.</p>
      <div class="points">
        {LENGTHS.map((l, i) => (
          <label key={l} for={`points-${i}`}>
            <span>{l}</span>
            <input id={`points-${i}`} type="number" inputMode="numeric" min={0} max={99} value={s.points[i]}
              onChange={(e) => {
                const table = [...s.points] as PointTable;
                table[i] = Math.min(99, Math.max(0, Math.round(Number(e.currentTarget.value)) || 0));
                set({ points: table });
              }} />
          </label>
        ))}
      </div>
      <Choice name="Hide missed words in a rush" value={s.mixIn ? 1 : 0} options={[[1, 'Yes, up to two'], [0, 'No']]} onPick={(v) => set({ mixIn: !!v })} />
      <Choice name="Seconds between hints" value={s.hintEvery} options={[[5, '5'], [10, '10'], [15, '15'], [30, '30']]} onPick={(hintEvery) => set({ hintEvery })} />
      <Choice name="Sound" value={s.sound ? 1 : 0} options={[[1, 'On'], [0, 'Off']]} onPick={(v) => set({ sound: !!v })} />

      {save.dropped.length > 0 && (
        <section class="backup">
          <h2>Words you’ve dropped</h2>
          <p class="aside">You’re never asked for these. Tap one to put it back.</p>
          <ul class="list">
            {save.dropped.map((w) => (
              <li key={w}><button aria-label={`Put back ${w}`} onClick={() => change((x) => { x.dropped = x.dropped.filter((d) => d !== w); })}>{w}</button></li>
            ))}
          </ul>
        </section>
      )}

      <section class="backup">
        <h2>Backup</h2>
        <p class="aside">Your progress is kept only in this browser. To move it to another device, copy a backup here and paste it there.</p>
        <div class="row"><button class="plain" onClick={copy}>Copy a backup</button></div>
        <label for="backup-text">Paste a backup</label>
        <textarea id="backup-text" rows={3} value={text} onInput={(e) => setText(e.currentTarget.value)} />
        <div class="row">
          <button class="plain" disabled={!text.trim()} onClick={restore}>Replace my progress with this</button>
          {sure ? (
            <>
              <button class="plain danger" onClick={() => { change((x) => Object.assign(x, emptySave(), { settings: x.settings, dropped: x.dropped })); setSure(false); setMessage('Progress erased.'); }}>Yes, erase it all</button>
              <button class="plain" onClick={() => setSure(false)}>Keep it</button>
            </>
          ) : <button class="plain" onClick={() => setSure(true)}>Erase my progress</button>}
        </div>
        <p role="status">{message}</p>
      </section>
    </main>
  );
}
