import Matter from 'matter-js';
import { SHAPES, W, H, TOP, type Shape, type Slot } from './shapes';
const { Engine, Bodies, Body, Composite, Events } = Matter;

export interface Coin {
  body: Matter.Body; rank: number;
  still: number; dry: number;        // s sans bouger, s sans trampoline
  charged: boolean; pushed: boolean; // critique assuré, relancée à la main
  rare: number;                      // s restantes en pièce rare
  ghost: number;                     // s restantes, 0 = vraie pièce
  touched: Set<number>;              // trampolines différents d'affilée
  born: number; lastWall: number; out: boolean;
  trail: { x: number; y: number }[];
}
export interface Handlers {
  hit(c: Coin, slot: number, x: number, y: number): void;
  wall?(c: Coin, x: number, y: number): void;
  clash?(a: Coin, b: Coin, x: number, y: number): void;
  exit?(c: Coin, x: number, y: number): void;                   // passée par-dessus bord
  respawn?(c: Coin, x: number, y: number, fell: boolean): void;
  neck?(c: Coin): void;
}
const STEP = 1 / 120;
const LAUNCH = 16.4;
export const STUCK = { still: 1.5, dry: 6 };
export const radius = (rank: number): number => Math.min(15, 11.5 + rank * 0.35);

export class Arena {
  engine = Engine.create({ gravity: { x: 0, y: 1.35, scale: 0.001 } });
  shape: Shape; coins: Coin[] = []; pads: (Matter.Body | null)[] = [];
  squash: number[] = []; time = 0;
  private acc = 0; private byBody = new Map<number, Coin>(); private padOf = new Map<number, number>();

  constructor(public map: number, private on: Handlers) {
    this.shape = SHAPES[map];
    const o = { isStatic: true, restitution: 0.72, friction: 0.01, label: 'wall' };
    const walls: Matter.Body[] = [];
    const l = this.shape.line;
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], len = Math.hypot(b.x - a.x, b.y - a.y);
      walls.push(Bodies.rectangle((a.x + b.x) / 2, (a.y + b.y) / 2, len + 6, 12, { ...o, angle: Math.atan2(b.y - a.y, b.x - a.x) }));
    }
    if (this.shape.post) walls.push(Bodies.circle(this.shape.post.x, this.shape.post.y, this.shape.post.r, { ...o, restitution: 0.95 }));
    Composite.add(this.engine.world, walls);
    this.pads = this.shape.slots.map(() => null); this.squash = this.shape.slots.map(() => 0);
    const touch = (e: Matter.IEventCollision<Matter.Engine>) => { for (const p of e.pairs) this.contact(p); };
    Events.on(this.engine, 'collisionStart', touch);
  }

  setPads(placed: boolean[]): void {
    placed.forEach((on, k) => {
      const old = this.pads[k];
      if (old && !on) { Composite.remove(this.engine.world, old); this.padOf.delete(old.id); this.pads[k] = null; }
      if (on && !this.pads[k]) {
        const s = this.shape.slots[k];
        const b = Bodies.rectangle(s.x, s.y, s.w, 12, { isStatic: true, angle: s.a, restitution: 0, friction: 0, label: 'pad', chamfer: { radius: 5 } });
        this.pads[k] = b; this.padOf.set(b.id, k); Composite.add(this.engine.world, b);
      }
    });
  }

  add(rank: number, at?: { x: number; y: number; vx?: number; vy?: number }, ghost = 0): Coin {
    const p = at ?? this.spawnPoint();
    const body = Bodies.circle(p.x, p.y, radius(rank), { restitution: 0.6, friction: 0.01, frictionAir: 0.0012, density: 0.002, label: 'coin' });
    Body.setVelocity(body, { x: at?.vx ?? (Math.random() - 0.5) * 3, y: at?.vy ?? 0 });
    const c: Coin = { body, rank, still: 0, dry: 0, charged: false, pushed: false, rare: 0, ghost, touched: new Set(), born: this.time, lastWall: -1, out: false, trail: [] };
    this.coins.push(c); this.byBody.set(body.id, c); Composite.add(this.engine.world, body);
    return c;
  }
  remove(c: Coin): void {
    const i = this.coins.indexOf(c);
    if (i >= 0) this.coins.splice(i, 1);
    this.byBody.delete(c.body.id); Composite.remove(this.engine.world, c.body);
  }
  setRank(c: Coin, rank: number): void {
    const f = radius(rank) / radius(c.rank);
    if (f !== 1) Body.scale(c.body, f, f);
    c.rank = rank;
  }
  private spawnPoint() { const s = this.shape.spawn; return { x: s.x + (Math.random() - 0.5) * s.w, y: TOP - 16 - Math.random() * 50 }; }
  private respawn(c: Coin, fell: boolean): void {
    this.on.respawn?.(c, c.body.position.x, c.body.position.y, fell);
    Body.setPosition(c.body, this.spawnPoint()); Body.setVelocity(c.body, { x: (Math.random() - 0.5) * 3, y: 0 });
    c.still = c.dry = 0; c.touched.clear(); c.charged = c.out = false; c.born = this.time; c.trail = [];
  }

  private contact(p: Matter.Pair): void {
    const a = this.byBody.get(p.bodyA.id), b = this.byBody.get(p.bodyB.id);
    const q = p.collision.supports[0] ?? p.bodyA.position;
    if (a && b) { this.on.clash?.(a, b, q.x, q.y); return; }
    const c = a ?? b; if (!c) return;
    const k = this.padOf.get((a ? p.bodyB : p.bodyA).id);
    if (k === undefined) {
      if (c.body.speed > 2.5 && this.time - c.lastWall > 0.15) { c.lastWall = this.time; this.on.wall?.(c, q.x, q.y); }
      return;
    }
    const s = this.shape.slots[k];
    const nx = Math.sin(s.a), ny = -Math.cos(s.a);
    // Sous la toile, la pièce rebondit comme sur une paroi.
    if ((c.body.position.x - s.x) * nx + (c.body.position.y - s.y) * ny < 0) return;
    this.launch(c, s, 0.92 + Math.random() * 0.16);
    this.squash[k] = 1; c.dry = c.still = 0;
    this.on.hit(c, k, q.x, q.y);
  }
  /** Renvoie la pièce selon l'inclinaison de la toile, toujours un peu vers le haut. */
  private launch(c: Coin, s: Slot, f: number): void {
    const nx = Math.sin(s.a), ny = -Math.cos(s.a), v = c.body.velocity;
    const off = ((c.body.position.x - s.x) * Math.cos(s.a) + (c.body.position.y - s.y) * Math.sin(s.a)) / (s.w / 2);
    // Une toile tournée vers le bas renvoie droit devant elle ; les autres visent un peu plus haut.
    let dx = nx + 0.16 * off * Math.cos(s.a), dy = ny > 0.1 ? ny : ny - 0.55 * (1 - Math.abs(ny));
    const l = Math.hypot(dx, dy); dx /= l; dy /= l;
    const vt = (v.x * Math.cos(s.a) + v.y * Math.sin(s.a)) * 0.25;
    const sp = LAUNCH * f * (0.8 + 0.2 * Math.abs(ny));
    this.pending.push([c, dx * sp + vt * Math.cos(s.a), dy * sp + vt * Math.sin(s.a)]);
  }
  // Matter résout le choc après l'événement : la vitesse voulue s'applique à la fin du pas.
  private pending: [Coin, number, number][] = [];

  /** Limite gauche ou droite de la paroi à cette hauteur, pour savoir si une pièce est dehors. */
  private edge(y: number, side: 0 | 1): number {
    let x = side ? -Infinity : Infinity; const l = this.shape.line;
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i]; if ((a.y - y) * (b.y - y) > 0 || a.y === b.y) continue;
      const v = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y); x = side ? Math.max(x, v) : Math.min(x, v);
    }
    return x;
  }

  /** Relance les pièces proches d'un trampoline. Rend le nombre de pièces touchées. */
  push(k: number, reach = 95): number {
    const s = this.shape.slots[k]; let n = 0;
    this.squash[k] = 1.6;
    for (const c of this.coins) {
      const d = Math.hypot(c.body.position.x - s.x, c.body.position.y - s.y);
      if (d > reach) continue;
      n++; c.pushed = true; c.dry = c.still = 0;
      Body.setVelocity(c.body, { x: Math.sin(s.a) * 9 + (Math.random() - 0.5) * 5, y: -LAUNCH * 1.05 });
    }
    return n;
  }

  step(dt: number, tempo = 1): void {
    this.acc += Math.min(dt, 0.1) * tempo;
    const h = this.coins.length > 120 ? STEP * 2 : STEP; // calcul allégé quand il y a foule
    while (this.acc >= h) { this.acc -= h; this.tick(h); }
  }
  private tick(STEP: number): void {
    const neck = this.shape.neck;
    const before = neck ? this.coins.map(c => c.body.position.y) : [];
    const list = this.coins.slice();
    Engine.update(this.engine, STEP * 1000);
    for (const [c, x, y] of this.pending) Body.setVelocity(c.body, { x, y });
    this.pending.length = 0;
    this.time += STEP;
    list.forEach((c, i) => {
      const p = c.body.position;
      if (c.ghost > 0 && (c.ghost -= STEP) <= 0) { this.remove(c); return; }
      if (c.rare > 0) c.rare = Math.max(0, c.rare - STEP);
      if (neck && (before[i] - neck.y) * (p.y - neck.y) < 0) { c.charged = true; this.on.neck?.(c); }
      c.still = c.body.speed < 0.6 ? c.still + STEP : 0; c.dry += STEP;
      const rim = this.shape.line, L = rim[0], R = rim[rim.length - 1];
      if (!c.out && c.ghost <= 0 && p.y > Math.min(L.y, R.y) && (p.x < this.edge(p.y, 0) || p.x > this.edge(p.y, 1))) { c.out = true; this.on.exit?.(c, p.x, p.y); }
      const fell = !(p.x > -150 && p.x < W + 150 && p.y > -600 && p.y < H + 40);
      if (fell || c.still > STUCK.still || c.dry > STUCK.dry) { if (c.ghost > 0) this.remove(c); else this.respawn(c, fell); }
    });
    for (let k = 0; k < this.squash.length; k++) this.squash[k] *= 0.955;
  }
}
