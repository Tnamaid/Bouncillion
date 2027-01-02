import { D } from './num';
import * as E from './economy';

/** Achats suivis : pièce, fusion, nouveau trampoline, moins cher, choisi. */
export type Buy = 'coin' | 'merge' | 'slot' | 'cheap' | 'up';
/** [log10 du prix, log10 des secondes pour rembourser le prix], null si sans effet. */
export type Worth = [number, number | null];
export type Event = { t: number; k: string; [x: string]: unknown };

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
/** Les montants sont gardés en log10 : lisible et compact, quelle que soit leur taille. */
export const lg = (n: D): number => (n.lte(0) ? -1 : r3(n.log10()));

const total = (s: E.State): D => E.idleRate(s, s.current).add(E.mapRate(s, s.current));
/** Rentabilité d'un achat, essayé sur une copie : la partie n'est pas touchée. */
function worth(s: E.State, cost: D, act: (c: E.State) => unknown): Worth {
  const c: E.State = { ...s, money: cost.mul(2).add(1), maps: s.maps.map((m, i) => (i === s.current ? { ...m, coins: m.coins.slice(), levels: m.levels.slice() } : m)) };
  const before = total(s); act(c);
  const more = total(c).sub(before);
  return [lg(cost), more.gt(0) ? r3(cost.div(more).log10()) : null];
}
export interface Options { coin: Worth; merge?: Worth; slot?: Worth; ups: Record<number, Worth> }
/** Toutes les options de la map affichée, à cet instant. */
export function options(s: E.State): Options {
  const i = s.current, m = s.maps[i], n = E.nextSlot(m);
  const o: Options = { coin: worth(s, E.coinCost(s, i), c => E.buyCoin(c, i)), ups: {} };
  if (E.mergePair(m)) o.merge = worth(s, E.mergeCost(s, i), c => E.merge(c, i));
  if (n >= 0) o.slot = worth(s, E.slotCost(i, n), c => E.buySlot(c, i));
  m.levels.forEach((l, k) => { if (l) o.ups[k] = worth(s, E.upCost(s, i, k), c => E.upgrade(c, i, k)); });
  return o;
}

export interface Chunk { game: string; n: number; ev: Event[] }
export interface Stored { game: string; cur: Chunk; queue: Chunk[]; count: number }
const SIZE = 300, KEEP = 40, BURST = 1.5;
const fresh = (queue: Chunk[] = []): Stored => { const game = Math.random().toString(36).slice(2, 12); return { game, cur: { game, n: 0, ev: [] }, queue, count: 0 }; };

export class Journal {
  d: Stored; on = true; dirty = false; taps = 0;
  private ready: Partial<Record<Buy, number>> = {}; private burst: Event | null = null; private burstEnd = 0;
  private snapIn = 0; private lastRun: D | null = null; private lastTime = 0;
  constructor(text: string | null = null) {
    this.d = fresh();
    try { const o = JSON.parse(text ?? ''); if (o && typeof o.game === 'string' && Array.isArray(o.cur?.ev) && Array.isArray(o.queue)) this.d = { ...this.d, ...o }; } catch { /* journal absent ou abîmé : on repart */ }
  }
  /** Nouvelle partie : nouveau journal, l'ancien reste à envoyer. */
  restart(): void { this.close(); this.d = fresh(this.d.queue); this.burst = null; this.ready = {}; this.lastRun = null; }
  text(): string { return JSON.stringify(this.d); }
  private close(): void { if (this.d.cur.ev.length) { this.d.queue.push(this.d.cur); if (this.d.queue.length > KEEP) this.d.queue.shift(); this.d.cur = { game: this.d.game, n: this.d.cur.n + 1, ev: [] }; } }

  add(s: E.State, k: string, x: Record<string, unknown> = {}): Event | null {
    if (!this.on) return null;
    const e: Event = { t: r3(s.time), k, ...x };
    this.burst = null; this.d.cur.ev.push(e); this.d.count++; this.dirty = true;
    if (this.d.cur.ev.length >= SIZE) this.close();
    return e;
  }
  /** À appeler souvent : retient depuis quand chaque achat est abordable. */
  watch(s: E.State, can: Partial<Record<Buy, boolean>>): void {
    for (const k of ['coin', 'merge', 'slot', 'cheap', 'up'] as Buy[]) { if (!can[k]) delete this.ready[k]; else this.ready[k] ??= s.time; }
  }
  /** À appeler juste avant d'essayer un achat ; la fonction rendue confirme qu'il a eu lieu. */
  buying(s: E.State, k: Buy, slot: number): () => void {
    if (!this.on) return () => {};
    const b = this.burst;
    if (b && b.b === k && b.m === s.current && s.time - this.burstEnd < BURST) return () => { b.n = (b.n as number) + 1; this.burstEnd = s.time; this.d.count++; this.dirty = true; delete this.ready[k]; };
    const x = { b: k, m: s.current, slot, n: 1, had: lg(s.money), rate: lg(total(s)), wait: r3(s.time - (this.ready[k] ?? s.time)), coins: s.maps[s.current].coins.length, o: options(s) };
    return () => { this.burst = this.add(s, 'buy', x); this.burstEnd = s.time; delete this.ready[k]; };
  }
  /** Photo de la partie toutes les 30 s de jeu. */
  tick(s: E.State, dt: number): void {
    if (!this.on || (this.snapIn -= dt) > 0) return;
    this.snapIn = 30;
    const sec = s.time - this.lastTime, real = this.lastRun && s.run.gte(this.lastRun) && sec > 1 ? s.run.sub(this.lastRun).div(sec) : null;
    this.lastRun = s.run; this.lastTime = s.time;
    const keep = this.burst;
    this.add(s, 'snap', { m: s.current, money: lg(s.money), run: lg(s.run), rate: lg(total(s)), real: real && lg(real), taps: this.taps, tokens: lg(s.tokens), pr: s.refontes,
      maps: s.maps.filter(m => m.unlocked).map(m => ({ c: m.coins.length, top: Math.max(...m.coins) + 1, l: m.levels.slice(), eff: r3(m.eff) })) });
    this.burst = keep; this.taps = 0;
  }
  /** Ce qu'il reste à envoyer, du plus ancien au plus récent. */
  pending(): Chunk[] { return [...this.d.queue, ...(this.dirty && this.d.cur.ev.length ? [this.d.cur] : [])]; }
  sent(c: Chunk, size: number): void {
    const i = this.d.queue.indexOf(c);
    if (i >= 0) this.d.queue.splice(i, 1); else if (c === this.d.cur && c.ev.length === size) this.dirty = false;
  }
}
