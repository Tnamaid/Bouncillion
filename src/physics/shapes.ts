export interface Pt { x: number; y: number }
export interface Slot extends Pt { a: number; w: number } // a = angle de la toile, normale vers l'intérieur
export interface Shape {
  line: Pt[];      // paroi, du bord gauche au bord droit, ouverte en haut
  slots: Slot[];   // trampolines, dans l'ordre d'achat : du fond vers les bords
  spawn: { x: number; w: number };
  post?: { x: number; y: number; r: number }; neck?: { y: number };
}
/** Taille du contenant, et marge visible autour pour voir tomber les pièces sorties. */
export const W = 400, H = 560, SIDE = 34;
/** Hauteur du bord, la même partout, et zone visible : les pièces apparaissent juste au-dessus. */
export const RIM = 150, TOP = RIM - 32, BOTTOM = 552;

const deg = Math.PI / 180;
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 48): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => { const t = (from + ((to - from) * i) / n) * deg; return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) }; });

/** Couvre une ligne de n trampolines bout à bout. La paroi va de gauche à droite : l'intérieur est au-dessus. */
function tile(line: Pt[], n: number): Slot[] {
  const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y));
  const L = at[at.length - 1];
  const P = (d: number): Pt => { let i = 1; while (i < at.length - 1 && at[i] < d) i++; const f = (d - at[i - 1]) / (at[i] - at[i - 1]); return { x: line[i - 1].x + (line[i].x - line[i - 1].x) * f, y: line[i - 1].y + (line[i].y - line[i - 1].y) * f }; };
  return Array.from({ length: n }, (_, k) => {
    const p = P((L * k) / n), q = P((L * (k + 1)) / n), a = Math.atan2(q.y - p.y, q.x - p.x), w = Math.hypot(q.x - p.x, q.y - p.y);
    return { x: (p.x + q.x) / 2 + Math.sin(a) * 11, y: (p.y + q.y) / 2 - Math.cos(a) * 11, a, w: w - 3 };
  });
}
/** Du milieu vers les bords, en alternant les côtés. */
const fromMiddle = (s: Slot[]): Slot[] => {
  const m = (s.length - 1) / 2; return s.map((x, i) => ({ x, d: Math.abs(i - m), i })).sort((a, b) => a.d - b.d || a.i - b.i).map(o => o.x);
};
/** Chaque segment de la paroi reçoit son nombre de trampolines. */
const edges = (line: Pt[], counts: number[]): Slot[] => counts.flatMap((n, i) => (n ? tile([line[i], line[i + 1]], n) : []));

const bol = [{ x: 16, y: RIM }, ...arc(200, 330, 184, 200, 180, 0), { x: 384, y: RIM }];
const entonnoir = [{ x: 16, y: 150 }, { x: 140, y: 530 }, { x: 260, y: 530 }, { x: 384, y: 150 }];
const sablier = [{ x: 16, y: 150 }, { x: 142, y: 292 }, { x: 142, y: 316 }, { x: 22, y: 412 }, { x: 40, y: 530 }, { x: 360, y: 530 }, { x: 378, y: 412 }, { x: 258, y: 316 }, { x: 258, y: 292 }, { x: 384, y: 150 }];
const escalier = [{ x: 16, y: RIM }, { x: 16, y: 480 }, { x: 145, y: 530 }, { x: 255, y: 530 }, { x: 384, y: 480 }, { x: 384, y: RIM }];
const couronne = arc(200, 318, 184, 212, 232.4, -52.4, 72);
const free = (x: number, y: number, a: number, w: number): Slot => ({ x, y, a: a * deg, w });

export const SHAPES: Shape[] = [
  { line: bol, slots: fromMiddle(tile(bol, 11)), spawn: { x: 200, w: 250 } },
  { line: entonnoir, slots: fromMiddle(edges(entonnoir, [5, 1, 5])), spawn: { x: 200, w: 260 } },
  { line: sablier, slots: fromMiddle(edges(sablier, [2, 0, 1, 1, 3, 1, 1, 0, 2])), spawn: { x: 200, w: 250 }, neck: { y: 304 } },
  { line: escalier, slots: (() => { const e = fromMiddle(edges(escalier, [3, 1, 1, 1, 3])); return [...e.slice(0, 3), free(90, 410, 12, 70), free(310, 410, -12, 70), free(200, 330, 0, 64), free(200, 200, 0, 50), ...e.slice(3)]; })(), spawn: { x: 200, w: 270 } },
  { line: couronne, slots: fromMiddle(tile(couronne, 13)), spawn: { x: 200, w: 150 }, post: { x: 200, y: 312, r: 42 } },
];
