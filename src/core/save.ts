import { D } from './num';
import { NODE, TUNE } from './content';
import { earnIdle, lv, newState, tighten, type State } from './economy';

const NUMS = ['money', 'run', 'best', 'tokens'] as const;
export const serialize = (s: State): string =>
  JSON.stringify({ ...s, ...Object.fromEntries(NUMS.map(k => [k, s[k].toString()])) });

const num = (v: unknown): D | null => {
  if (typeof v !== 'string' || !/^\d/.test(v)) return null;
  const d = D(v); return Number.isFinite(d.mantissa) && Number.isFinite(d.exponent) ? d : null;
};
const int = (v: unknown, min: number, def: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.floor(v) : def;

/** Rend null si le texte n'est pas une sauvegarde. Répare ce qui peut l'être. */
export function deserialize(text: string | null): State | null {
  if (!text) return null;
  let o: any;
  try { o = JSON.parse(text); } catch { return null; }
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.maps)) return null;
  const s = newState();
  for (const k of NUMS) {
    const d = num(o[k]); if (d) s[k] = d;
  }
  if (o.tree && typeof o.tree === 'object') for (const [id, l] of Object.entries(o.tree))
    if (Object.hasOwn(NODE, id)) s.tree[id] = Math.min(NODE[id].max, int(l, 0, 0));
  s.maps.forEach((m, i) => {
    const p = o.maps[i];
    if (!p || typeof p !== 'object') return;
    m.unlocked = i === 0 || p.unlocked === true;
    m.bought = int(p.bought, 0, 0);
    if (Array.isArray(p.coins)) {
      const c = p.coins.map((r: unknown) => int(r, 0, -1)).filter((r: number) => r >= 0).slice(0, 3000);
      if (c.length) { m.coins = c; tighten(m); }
    }
    if (Array.isArray(p.levels)) m.levels = m.levels.map((d, k) => int(p.levels[k], d, d));
    if (typeof p.eff === 'number' && p.eff > 0 && p.eff < 1000) m.eff = p.eff;
    m.earned = num(p.earned) ?? m.earned;
    // Anciennes parties : la première map date du début de la partie, les autres de maintenant.
    m.since = int(p.since, 1, Date.now() - (i === 0 ? int(o.time, 0, 0) * 1000 : 0));
  });
  s.current = int(o.current, 0, 0);
  if (!s.maps[s.current]?.unlocked) s.current = 0;
  s.refontes = int(o.refontes, 0, 0);
  s.time = int(o.time, 0, 0); s.runTime = int(o.runTime, 0, 0);
  for (const k of ['coin', 'merge', 'up', 'slot'] as const) s.auto[k] = o.auto?.[k] !== false;
  s.sound = o.sound !== false; s.calm = o.calm === true; s.track = o.track !== false;
  s.seen = int(o.seen, 0, Date.now());
  return s;
}

export const offlineCap = (s: State): number => (TUNE.offlineHours + 4 * lv(s, 'a6')) * 3600;
/** Ajoute les gains d'une absence. Une horloge reculée ne rapporte rien et ne retire rien. */
export function offline(s: State, now: number): { sec: number; gain: D } {
  const sec = Math.max(0, Math.min((now - s.seen) / 1000, offlineCap(s)));
  s.seen = now;
  return { sec, gain: earnIdle(s, null, sec) };
}
