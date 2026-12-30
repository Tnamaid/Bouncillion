import { SHAPES, W, H, SIDE, TOP, BOTTOM, type Shape } from '../physics/shapes';
import { radius, type Arena, type Coin } from '../physics/arena';

export const THEME = [
  { bg: '#0c4f55', lite: '#13636a', deep: '#083a40' }, { bg: '#7d2440', lite: '#92304e', deep: '#57152b' },
  { bg: '#7a3f1d', lite: '#8f4e27', deep: '#532810' }, { bg: '#28437f', lite: '#345394', deep: '#1a2e5b' },
  { bg: '#54286a', lite: '#66347f', deep: '#3a1a4b' },
];
const COINS = [
  ['#e08a4a', '#9a4f1f', '#ffc79b'], ['#dfe6ea', '#8595a0', '#ffffff'], ['#ffc93c', '#b9770a', '#fff0a8'],
  ['#4fd18b', '#17794a', '#b8ffd6'], ['#ff6b6b', '#a42a36', '#ffc2c2'], ['#58b7ff', '#1f63a8', '#c9e8ff'],
  ['#c58bff', '#6c3aa8', '#ecd6ff'], ['#fff3d6', '#bfa36a', '#ffffff'], ['#ff8ad0', '#a83a7d', '#ffd6ef'], ['#3b3b52', '#14141f', '#9a9ac0'],
];
export const coinColor = (rank: number): string => COINS[rank % COINS.length][0];
const cache = new Map<string, HTMLCanvasElement>();
function coinSprite(rank: number, rare: boolean): HTMLCanvasElement {
  const key = `${rank}${rare}`; const hit = cache.get(key); if (hit) return hit;
  const [m, d, l] = COINS[rank % COINS.length], r = radius(rank) * 3, c = document.createElement('canvas');
  c.width = c.height = r * 2 + 24; const g = c.getContext('2d')!; g.translate(r + 12, r + 12);
  const disc = (R: number, f: string, x = 0, y = 0) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); };
  if (rare) disc(r + 10, '#fff7c2');
  disc(r, d); disc(r * 0.93, m, -r * 0.03, -r * 0.05); disc(r * 0.72, d); disc(r * 0.7, m, r * 0.015, r * 0.03);
  g.strokeStyle = l; g.lineWidth = r * 0.1; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r * 0.83, 3.5, 4.8); g.stroke();
  g.fillStyle = rank % COINS.length === 9 ? l : d; g.font = `${r * (rank > 98 ? 0.6 : 0.85)}px 'Lilita One',sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(rank + 1), 0, r * 0.06);
  cache.set(key, c); return c;
}
export const clearSprites = (): void => cache.clear();

export interface Pop { x: number; y: number; text: string; big: number; t: number }
export interface Spark { x: number; y: number; vx: number; vy: number; t: number; c: string }
export interface Scene { arena: Arena; levels: number[]; sel: number; cheap: number; next: number; can: boolean[]; over: number[]; pops: Pop[]; sparks: Spark[]; shake: number; rain: boolean; calm: boolean; time: number }

function container(g: CanvasRenderingContext2D, s: Shape): void {
  g.lineJoin = g.lineCap = 'round';
  {
    g.beginPath(); s.line.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.fillStyle = '#ffffff12'; g.fill();
    g.strokeStyle = '#00000038'; g.lineWidth = 16; g.save(); g.translate(0, 5); g.stroke(); g.restore();
    g.strokeStyle = '#fff3d6'; g.lineWidth = 13; g.stroke();
    g.strokeStyle = '#d9bf8b'; g.lineWidth = 3; g.setLineDash([1, 22]); g.stroke(); g.setLineDash([]);
  }
  if (s.post) {
    const { x, y, r } = s.post; const d = (R: number, f: string, dy = 0) => { g.fillStyle = f; g.beginPath(); g.arc(x, y + dy, R, 0, 7); g.fill(); };
    d(r, '#00000038', 6); d(r, '#fff3d6'); d(r * 0.78, '#ff5a4e'); d(r * 0.5, '#fff3d6'); d(r * 0.24, '#ff5a4e');
  }
}
/** Fond de fête foraine : rayons, guirlande, chapiteaux au loin. */
function backdrop(g: CanvasRenderingContext2D, map: number, x0: number, w: number, y0: number, h: number): void {
  const t = THEME[map]; g.fillStyle = t.bg; g.fillRect(x0, y0, w, h);
  g.fillStyle = t.lite; const cx = 200, cy = 300, R = Math.hypot(w, h);
  for (let i = 0; i < 16; i += 2) { const a = (i / 16) * Math.PI * 2 + 0.1; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a + 0.39) * R, cy + Math.sin(a + 0.39) * R); g.fill(); }
  g.fillStyle = t.deep; const base = y0 + h;
  for (const [x, s] of [[20, 1], [200, 1.5], [385, 1.1], [-150, 1.3], [560, 1.3]]) {
    g.beginPath(); g.moveTo(x - 90 * s, base); g.lineTo(x - 80 * s, base - 50 * s); g.quadraticCurveTo(x - 25 * s, base - 75 * s, x, base - 125 * s); g.quadraticCurveTo(x + 25 * s, base - 75 * s, x + 80 * s, base - 50 * s); g.lineTo(x + 90 * s, base); g.fill();
  }
  const n = Math.ceil(w / 34), y = y0 + 6; g.strokeStyle = '#fff3d6'; g.lineWidth = 2;
  const yy = (x: number) => y + 16 * Math.sin(((x - x0) / w) * Math.PI * 2) ** 2;
  g.beginPath(); for (let i = 0; i <= n * 3; i++) { const x = x0 + (i / (n * 3)) * w; g.lineTo(x, yy(x)); } g.stroke();
  const cols = ['#ff5a4e', '#ffc93c', '#fff3d6'];
  for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) / n) * w; g.fillStyle = cols[i % 3]; g.beginPath(); g.moveTo(x - 11, yy(x - 11)); g.lineTo(x + 11, yy(x + 11)); g.lineTo(x, yy(x) + 20); g.fill(); }
}

export class Renderer {
  g: CanvasRenderingContext2D; k = 1; ox = 0; oy = 0; private bg: HTMLCanvasElement | null = null; private key = '';
  constructor(public cv: HTMLCanvasElement) { this.g = cv.getContext('2d')!; }
  resize(): void {
    const d = Math.min(window.devicePixelRatio || 1, 2.5), w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (!w || !h) return;
    if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
    this.k = Math.min((w * d) / (W + SIDE * 2), (h * d) / (BOTTOM - TOP)); this.ox = (w * d - W * this.k) / 2; this.oy = -TOP * this.k;
  }
  toWorld(cx: number, cy: number): { x: number; y: number } {
    const r = this.cv.getBoundingClientRect(), d = this.cv.width / r.width;
    return { x: ((cx - r.left) * d - this.ox) / this.k, y: ((cy - r.top) * d - this.oy) / this.k };
  }
  private static(map: number): HTMLCanvasElement {
    const key = [map, this.cv.width, this.cv.height].join();
    if (this.bg && this.key === key) return this.bg;
    const c = document.createElement('canvas'); c.width = this.cv.width; c.height = this.cv.height;
    const g = c.getContext('2d')!; g.setTransform(this.k, 0, 0, this.k, this.ox, this.oy);
    backdrop(g, map, -this.ox / this.k, c.width / this.k, -this.oy / this.k, c.height / this.k); container(g, SHAPES[map]);
    this.bg = c; this.key = key; return c;
  }
  draw(s: Scene): void {
    const g = this.g, a = s.arena; if (!this.cv.width) return;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.static(a.map), 0, 0);
    const sh = s.calm ? 0 : s.shake;
    g.setTransform(this.k, 0, 0, this.k, this.ox + (Math.random() - 0.5) * sh * this.k, this.oy + (Math.random() - 0.5) * sh * this.k);
    if (s.rain) { g.fillStyle = '#ffc93c26'; g.fillRect(-300, -100, W + 600, H + 200); }
    a.shape.slots.forEach((sl, k) => {
      const w = sl.w / 2, on = s.levels[k] > 0;
      if (!on && k !== s.next) return;
      g.save(); g.translate(sl.x, sl.y); g.rotate(sl.a);
      if (!on) { g.strokeStyle = '#fff3d6a0'; g.lineWidth = 3; g.setLineDash([6, 7]); g.beginPath(); g.roundRect(-w, -6, w * 2, 12, 6); g.stroke(); g.setLineDash([]); g.restore(); return; }
      const q = a.squash[k] * 9, hot = s.over[k] > 0;
      g.strokeStyle = '#fff3d6'; g.lineWidth = 3; g.lineCap = 'round';
      for (const x of [-w + 8, w - 8]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x * 0.9, 13); g.stroke(); }
      const ring = s.sel === k ? '#ffffff' : s.cheap === k ? '#ffc93c' : '';
      if (s.sel === k && s.cheap === k) { g.strokeStyle = '#ffc93c'; g.lineWidth = 22; g.beginPath(); g.moveTo(-w + 5, 0); g.quadraticCurveTo(0, q * 2, w - 5, 0); g.stroke(); }
      g.strokeStyle = ring || '#7d1b1a'; g.lineWidth = ring ? 17 : 13; g.beginPath(); g.moveTo(-w + 5, 0); g.quadraticCurveTo(0, q * 2, w - 5, 0); g.stroke();
      g.strokeStyle = hot ? '#ffe45c' : '#ff5a4e'; g.lineWidth = 9; g.beginPath(); g.moveTo(-w + 5, 0); g.quadraticCurveTo(0, q * 2, w - 5, 0); g.stroke();
      g.strokeStyle = hot ? '#ffffff' : '#ff9d8f'; g.lineWidth = 2; g.beginPath(); g.moveTo(-w + 8, -2.5); g.quadraticCurveTo(0, q * 2 - 2.5, w - 8, -2.5); g.stroke();
      g.restore();
      const ny = -Math.cos(sl.a), nx = Math.sin(sl.a);
      g.font = "13px 'Lilita One',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
      const lx = sl.x - nx * 15, ly = sl.y - ny * 15, t = String(s.levels[k]);
      const lit = s.sel === k; g.fillStyle = lit ? '#ffffff' : s.can[k] ? '#ffc93c' : '#2b1a1f'; const tw = g.measureText(t).width + 10; g.beginPath(); g.roundRect(lx - tw / 2, ly - 8, tw, 16, 8); g.fill();
      g.fillStyle = lit || s.can[k] ? '#2b1a1f' : '#fff3d6'; g.fillText(t, lx, ly + 0.5);
    });
    const plain = s.calm || a.coins.length > 90; // les traînées coûtent cher quand il y a foule
    for (const c of a.coins) this.coin(c, plain);
    for (const p of s.sparks) { g.globalAlpha = Math.max(0, p.t * 2); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, 3.2 * p.t + 1, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const p of s.pops) {
      const size = 15 + p.big * 8, life = 1 - p.t / (0.8 + p.big * 0.35), up = (1 - (1 - (1 - life)) ** 2) * 34;
      if (life <= 0) continue;
      g.globalAlpha = Math.min(1, life * 2.5); g.font = `${size * (1 + Math.max(0, 0.15 - p.t) * 2)}px 'Lilita One',sans-serif`;
      const half = g.measureText(p.text).width / 2, x = Math.max(half + 6, Math.min(W - half - 6, p.x));
      g.strokeStyle = '#2b1a1f'; g.lineWidth = 5; g.strokeText(p.text, x, p.y - 20 - up); g.fillStyle = ['#fff3d6', '#ffc93c', '#ff8a7d', '#ffffff'][p.big]; g.fillText(p.text, x, p.y - 20 - up);
    }
    g.globalAlpha = 1;
  }
  private coin(c: Coin, calm: boolean): void {
    const g = this.g, p = c.body.position, r = radius(c.rank);
    if (!calm && c.trail.length > 1) {
      g.strokeStyle = c.rare > 0 ? '#fff0a8' : coinColor(c.rank); g.lineCap = 'round';
      for (let i = 1; i < c.trail.length; i++) { g.globalAlpha = (i / c.trail.length) * 0.3; g.lineWidth = r * 1.5 * (i / c.trail.length); g.beginPath(); g.moveTo(c.trail[i - 1].x, c.trail[i - 1].y); g.lineTo(c.trail[i].x, c.trail[i].y); g.stroke(); }
    }
    g.globalAlpha = c.ghost > 0 ? Math.min(0.6, c.ghost) : 1;
    const im = coinSprite(c.rank, c.rare > 0 || c.charged), z = im.width / 3;
    g.save(); g.translate(p.x, p.y); g.rotate(c.body.angle * 0.5); g.drawImage(im, -z / 2, -z / 2, z, z); g.restore(); g.globalAlpha = 1;
  }
}
/** Vignette d'une map pour le panneau Maps. */
export function thumb(cv: HTMLCanvasElement, map: number, levels: number[], locked: boolean): void {
  cv.width = 228; cv.height = 300; const g = cv.getContext('2d')!; g.setTransform(0.52, 0, 0, 0.52, 10, 0);
  g.fillStyle = THEME[map].bg; g.fillRect(-20, 0, 460, 600); g.globalAlpha = locked ? 0.4 : 1; container(g, SHAPES[map]);
  g.lineCap = 'round'; g.lineWidth = 16; g.strokeStyle = '#ff5a4e';
  SHAPES[map].slots.forEach((s, k) => { if (!levels[k]) return; const x = Math.cos(s.a) * s.w / 2, y = Math.sin(s.a) * s.w / 2; g.beginPath(); g.moveTo(s.x - x, s.y - y); g.lineTo(s.x + x, s.y + y); g.stroke(); });
}
