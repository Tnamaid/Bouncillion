let ctx: AudioContext | null = null, last = 0;
export let enabled = true;
export const setSound = (on: boolean): void => { enabled = on; };
/** À appeler depuis un geste : les navigateurs bloquent le son avant. */
export function wake(): void {
  try { ctx ??= new AudioContext(); if (ctx.state === 'suspended') void ctx.resume().catch(() => {}); } catch { ctx = null; }
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
function tone(f: number, vol: number, len: number, type: OscillatorType = 'sine', delay = 0): void {
  if (!ctx || !enabled || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
}
export function ping(slot: number): void {
  const n = performance.now(); if (n - last < 55) return; last = n;
  tone(520 * 2 ** (SCALE[slot % 9] / 12), 0.035, 0.22, 'triangle');
}
export const chord = (n = 3): void => { for (let i = 0; i < n; i++) tone(660 * 2 ** (SCALE[i * 2] / 12), 0.05, 0.35, 'triangle', i * 0.06); };
export const click = (): void => tone(300, 0.04, 0.08, 'square');
