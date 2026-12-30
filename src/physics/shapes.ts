export interface Pt { x: number; y: number }
export interface Slot extends Pt { a: number; w: number } // a = angle de la toile, normale vers l'intérieur
export interface Shape { lines: Pt[][]; slots: Slot[]; spawn: { x: number; y: number; w: number }; post?: { x: number; y: number; r: number }; neck?: { y: number; x0: number; x1: number } }
export const W = 400, H = 560;

const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 40): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return { x: cx + rx * Math.cos(t), y: cy + ry * Math.sin(t) }; });
/** Trampoline posé sur une ellipse, au paramètre t. */
const onArc = (cx: number, cy: number, rx: number, ry: number, t: number, w: number): Slot => {
  const nx = -Math.cos(t) / rx, ny = -Math.sin(t) / ry, l = Math.hypot(nx, ny);
  const ux = nx / l, uy = ny / l;
  return { x: cx + rx * Math.cos(t) + ux * 14, y: cy + ry * Math.sin(t) + uy * 14, a: Math.atan2(ux, -uy), w };
};
const deg = Math.PI / 180;
const sl = (x: number, y: number, a: number, w: number): Slot => ({ x, y, a: a * deg, w });

export const SHAPES: Shape[] = [
  { // Bol
    lines: [[{ x: 16, y: 70 }, ...arc(200, 330, 184, 200, 180 * deg, 0), { x: 384, y: 70 }]],
    slots: [90, 64, 116, 40, 140, 17, 163].map((t, i) => onArc(200, 330, 184, 200, t * deg, i ? 66 : 74)),
    spawn: { x: 200, y: 60, w: 260 },
  },
  { // Entonnoir
    lines: [[{ x: 16, y: 70 }, { x: 16, y: 170 }, { x: 142, y: 530 }, { x: 258, y: 530 }, { x: 384, y: 170 }, { x: 384, y: 70 }]],
    slots: [sl(200, 516, 0, 88), sl(116, 414, 70.7, 72), sl(284, 414, -70.7, 72), sl(83, 318, 70.7, 72), sl(317, 318, -70.7, 72), sl(49, 222, 70.7, 72), sl(351, 222, -70.7, 72)],
    spawn: { x: 200, y: 60, w: 260 },
  },
  { // Sablier
    lines: [
      [{ x: 16, y: 70 }, { x: 16, y: 170 }, { x: 146, y: 290 }, { x: 146, y: 316 }, { x: 16, y: 420 }, { x: 16, y: 500 }, { x: 70, y: 530 }, { x: 330, y: 530 }, { x: 384, y: 500 }, { x: 384, y: 420 }, { x: 254, y: 316 }, { x: 254, y: 290 }, { x: 384, y: 170 }, { x: 384, y: 70 }],
    ],
    slots: [sl(200, 516, 0, 80), sl(112, 516, 0, 70), sl(288, 516, 0, 70), sl(97, 228, 42.7, 74), sl(303, 228, -42.7, 74), sl(30, 455, 90, 60), sl(370, 455, -90, 60), sl(200, 180, 0, 56)],
    spawn: { x: 200, y: 60, w: 280 }, neck: { y: 303, x0: 146, x1: 254 },
  },
  { // Escalier
    lines: [[{ x: 16, y: 70 }, { x: 16, y: 490 }, { x: 150, y: 530 }, { x: 250, y: 530 }, { x: 384, y: 490 }, { x: 384, y: 70 }]],
    slots: [sl(200, 516, 0, 84), sl(84, 440, 12, 72), sl(316, 440, -12, 72), sl(200, 372, 0, 66), sl(70, 304, 14, 68), sl(330, 304, -14, 68), sl(200, 238, 0, 60), sl(200, 130, 0, 46)],
    spawn: { x: 200, y: 60, w: 300 },
  },
  { // Couronne
    lines: [arc(200, 320, 184, 210, -90 * deg, 270 * deg, 80)],
    slots: [90, 64, 116, 38, 142, 12, 168, -14, 194].map((t, i) => onArc(200, 320, 184, 210, t * deg, i ? 66 : 74)),
    spawn: { x: 200, y: 160, w: 170 }, post: { x: 200, y: 310, r: 44 },
  },
];
