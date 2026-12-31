import { D, fmt, tierOf, suffix } from './core/num';
import { MAPS, TUNE } from './core/content';
import * as E from './core/economy';
import { Arena, type Coin } from './physics/arena';
import type { Pop, Spark } from './ui/draw';
import { coinColor } from './ui/draw';
import { chord, ping } from './ui/sound';

/** Relie la physique de la map affichée aux règles du jeu. */
export class Play {
  arena!: Arena; pops: Pop[] = []; sparks: Spark[] = []; shake = 0; over: number[] = []; sel = -1;
  combo = 1; rainLeft = 0; onTier: (name: string) => void = () => {};
  private count: number[] = []; private comboAge = 0; private rainIn = 60; private avg = 0; private autoIn = 0;
  private window = 0; private windowGain = D(0); private mult = D(1); private popIn = 0;

  constructor(public s: E.State) { this.enter(s.current); }

  enter(map: number): void {
    this.s.current = map; this.sel = -1; this.combo = 1; this.avg = 0; this.window = 0; this.windowGain = D(0);
    this.pops = []; this.sparks = []; this.lastBig = [-9, -9, -9, -9]; this.over = MAPS[map].slotCosts.map(() => 0); this.count = this.over.slice();
    this.arena = new Arena(map, {
      hit: (c, k, x, y) => this.hit(c, k, x, y),
      wall: (c, x, y) => { const l = this.lv('p5'); if (l) this.side(c, 0.04 * l, x, y); },
      clash: (a, b, x, y) => { if (this.lv('p7')) this.side(a.rank > b.rank ? a : b, 0.25, x, y); },
      exit: (c, x, y) => { const l = this.lv('p3'); if (l) { this.side(c, 3 * l, x, y); this.burst(x, y, '#ffc93c', 8); } },
      respawn: (_c, x, y, fell) => { if (!fell) this.burst(x, y, '#ffffff', 5); },
    });
    this.sync();
  }
  private lv(id: string): number { return E.lv(this.s, id); }
  get map(): E.MapState { return this.s.maps[this.s.current]; }

  /** Aligne les pièces et trampolines à l'écran sur l'état du jeu. */
  sync(): void {
    const m = this.map;
    this.arena.setPads(m.levels.map(l => l > 0));
    const spare: Coin[] = [], want = m.coins.slice();
    for (const c of this.arena.coins) { if (c.ghost > 0) continue; const i = want.indexOf(c.rank); if (i >= 0) want.splice(i, 1); else spare.push(c); }
    want.sort((a, b) => b - a);
    for (const r of want) {
      const c = spare.pop();
      if (!c) { this.arena.add(r); continue; }
      this.arena.setRank(c, r); this.burst(c.body.position.x, c.body.position.y, coinColor(r), 14);
    }
    for (const c of spare) { this.burst(c.body.position.x, c.body.position.y, coinColor(c.rank), 6); this.arena.remove(c); }
  }

  private pay(g: D): void { E.earn(this.s, g, this.s.current); this.windowGain = this.windowGain.add(g); }
  /** Petit gain (paroi, choc) : une part d'un rebond moyen. */
  private side(c: Coin, share: number, x: number, y: number): void {
    let p = D(0), n = 0; this.map.levels.forEach((l, k) => { if (l) { p = p.add(E.power(k, l)); n++; } });
    this.pay(E.coinValue(c.rank).mul(p).div(n).mul(this.mult).mul(share)); this.burst(x, y, '#ffc93c', 1);
  }
  private hit(c: Coin, k: number, x: number, y: number): void {
    const s = this.s, id = MAPS[s.current].id; let f = 1, crit = false;
    const maxCombo = 1 + (id === 'entonnoir' ? 2 : 0) + 0.5 * this.lv('f5');
    this.combo = Math.min(maxCombo, this.combo + 0.02); this.comboAge = 0; f *= this.combo;
    if (id === 'escalier') { if (c.touched.has(k)) c.touched.clear(); c.touched.add(k); f *= 1 + 0.5 * (c.touched.size - 1); }
    if (c.charged || Math.random() < 0.01 + 0.02 * this.lv('f1')) {
      crit = true; c.charged = false; const cf = 10 + 5 * this.lv('f2'); f *= cf; if (Math.random() < 0.1 * this.lv('f4')) f *= cf;
    }
    if (c.rare > 0) f *= 20 + 10 * this.lv('f6');
    else if (Math.random() < 0.002 * (1 + 0.5 * this.lv('f3')) * (id === 'couronne' ? 5 : 1)) c.rare = 8;
    if (c.pushed) { c.pushed = false; f *= 1.5 + 0.6 * this.lv('p4'); }
    if (this.over[k] > 0) f *= 10;
    else if (this.lv('p8') && ++this.count[k] >= 40) { this.count[k] = 0; this.over[k] = 5; }
    const g = E.hitGain(s, s.current, c.rank, k, this.mult).mul(f); this.pay(g);
    if (crit && this.lv('f7') && c.ghost <= 0 && this.arena.coins.length < this.map.coins.length + 16)
      this.ghosts.push([c.rank, c.body.position.x, c.body.position.y - 4]);
    // L'effet grandit avec l'écart au gain habituel.
    const lg = g.log10(), d = lg - this.avg; this.avg = this.avg ? this.avg + d * 0.02 : lg;
    // Au plus un grand affichage de chaque taille à la fois : sinon les nombres se recouvrent.
    let big = d > 2.2 ? 3 : d > 1.3 ? 2 : d > 0.7 ? 1 : 0;
    while (big && this.arena.time - this.lastBig[big] < [0, 0.35, 0.8, 1.6][big]) big--;
    if (big) this.lastBig[big] = this.arena.time;
    const crowded = !big && this.pops.some(p => Math.abs(p.x - x) < 70 && Math.abs(p.y - y) < 26 && p.t < 0.5);
    if (big || (this.popIn <= 0 && !crowded)) { this.popIn = 0.12; if (this.pops.length > 16) this.pops.shift(); this.pops.push({ x, y, text: '+' + fmt(g), big, t: 0 }); }
    this.burst(x, y, crit ? '#ffc93c' : '#fff3d6', big ? 8 + big * 5 : 3);
    if (big > 1) { this.shake = Math.max(this.shake, big * 3); chord(big); } else ping(k);
  }
  // Une pièce ne peut pas être ajoutée pendant le calcul des chocs.
  private lastBig = [-9, -9, -9, -9];
  private ghosts: [number, number, number][] = [];

  burst(x: number, y: number, c: string, n: number): void {
    if (this.s.calm) return;
    for (let i = 0; i < n && this.sparks.length < 160; i++) { const a = Math.random() * 7, v = 40 + Math.random() * 130; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, t: 0.5 + Math.random() * 0.3, c }); }
  }
  tap(x: number, y: number): void {
    let best = -1, bd = 46;
    this.arena.shape.slots.forEach((q, k) => { if (!this.map.levels[k]) return; const d = Math.hypot(q.x - x, (q.y - y) * 0.9); if (d < bd) { bd = d; best = k; } });
    this.sel = best; // toucher à côté désélectionne
    if (best >= 0) { this.arena.push(best); this.burst(this.arena.shape.slots[best].x, this.arena.shape.slots[best].y, '#ff9d8f', 10); }
  }

  tick(dt: number): void {
    const s = this.s; s.time += dt; s.runTime += dt; this.mult = E.mapMult(s, s.current);
    if (this.lv('f8')) {
      if (this.rainLeft > 0) this.rainLeft -= dt; else if ((this.rainIn -= dt) <= 0) { this.rainIn = 60; this.rainLeft = 6; chord(4); }
      if (this.rainLeft > 0) for (const c of this.arena.coins) c.rare = Math.max(c.rare, 0.1);
    }
    this.comboAge += dt; if (this.comboAge > 0.8) this.combo = 1;
    this.popIn -= dt; this.over = this.over.map(o => Math.max(0, o - dt));
    this.arena.step(dt, 1 + 0.08 * this.lv('p2'));
    for (const [r, x, y] of this.ghosts) this.arena.add(r, { x, y, vx: (Math.random() - 0.5) * 10, vy: -13 }, 4);
    this.ghosts = [];
    E.earnIdle(s, s.current, dt);
    this.window += dt;
    if (this.window >= 5) { // rendement réel, utilisé quand la map n'est plus affichée
      const x = this.windowGain.div(E.perHitSecond(s, s.current).mul(this.window)).toNumber();
      if (Number.isFinite(x)) this.map.eff = Math.max(0.05, Math.min(999, this.map.eff * 0.85 + x * 0.15));
      this.window = 0; this.windowGain = D(0);
    }
    const before = this.tier; this.tier = Math.max(before, tierOf(s.best));
    if (before >= 0 && this.tier > before && this.tier > 0) this.onTier(suffix(this.tier));
    if ((this.autoIn -= dt) <= 0) { this.autoIn = 0.25; if (E.autoStep(s).some(e => e.map === s.current && e.type !== 'up')) this.sync(); }
    for (const p of this.pops) p.t += dt; this.pops = this.pops.filter(p => p.t < 0.8 + p.big * 0.35);
    for (const p of this.sparks) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; } this.sparks = this.sparks.filter(p => p.t > 0);
    this.shake = this.shake < 0.3 ? 0 : this.shake * Math.exp(-dt * 9);
    if (Math.floor(s.time * 40) % 2 === 0) for (const c of this.arena.coins) { c.trail.push({ x: c.body.position.x, y: c.body.position.y }); if (c.trail.length > 6) c.trail.shift(); }
  }
  private tier = -1;
  rate(): D { return E.idleRate(this.s, this.s.current).add(E.mapRate(this.s, this.s.current)); }
}
export { TUNE };
