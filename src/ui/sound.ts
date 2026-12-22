let ctx: AudioContext | undefined;

const TUNES = {
  step: [[520, 0, 0.03, 0.04]],
  good: [[523, 0, 0.09, 0.12], [784, 0.07, 0.14, 0.12]],
  great: [[523, 0, 0.08, 0.12], [659, 0.07, 0.08, 0.12], [988, 0.14, 0.22, 0.13]],
  bad: [[170, 0, 0.12, 0.1]],
  tick: [[880, 0, 0.04, 0.06]],
  end: [[784, 0, 0.14, 0.12], [587, 0.14, 0.14, 0.12], [392, 0.28, 0.3, 0.12]],
} satisfies Record<string, number[][]>;

/** Plays a short made-up tune: [pitch, start, length, loudness] per note. */
export function play(name: keyof typeof TUNES, on: boolean): void {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    for (const [pitch, start, length, loud] of TUNES[name]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + start;
      osc.type = 'triangle';
      osc.frequency.value = pitch;
      gain.gain.setValueAtTime(loud, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + length);
    }
  } catch {
    // No sound is fine.
  }
}
