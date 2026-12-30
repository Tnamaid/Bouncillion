import Decimal from 'break_infinity.js';
export { Decimal };
export type D = Decimal;
export const D = (v: number | string | Decimal): Decimal => new Decimal(v);

const BASE = ['', 'K', 'M', 'B', 'T'];
const L = 'abcdefghijklmnopqrstuvwxyz';

/** 0 → '', 1 → K … 4 → T, 5 → aa, 6 → ab … puis aaa après zz. */
export function suffix(tier: number): string {
  if (tier < BASE.length) return BASE[tier];
  let i = tier - BASE.length;
  let len = 2;
  while (i >= 26 ** len) { i -= 26 ** len; len++; }
  let s = '';
  for (let k = 0; k < len; k++) { s = L[i % 26] + s; i = Math.floor(i / 26); }
  return s;
}

export const tierOf = (n: D): number => (n.lt(1000) ? 0 : Math.floor(n.e / 3));

/** Trois chiffres significatifs, arrondi vers le bas pour ne jamais annoncer plus qu'on a. */
export function fmt(n: D): string {
  if (n.lt(0)) return '-' + fmt(n.neg());
  if (n.lt(1000)) {
    const v = n.toNumber();
    if (v >= 100 || Math.abs(v - Math.round(v)) < 0.005) return String(Math.floor(v + 0.005));
    return (Math.floor(v * 10 + 1e-6) / 10).toString().replace('.', ',');
  }
  const tier = Math.floor(n.e / 3);
  const v = n.mantissa * 10 ** (n.e - tier * 3);
  const dec = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  const p = 10 ** dec;
  return (Math.floor(v * p + 1e-6) / p).toFixed(dec).replace('.', ',') + '\u00a0' + suffix(tier);
}

export function fmtTime(sec: number): string {
  if (sec < 60) return `${Math.floor(sec)} s`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min`;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Durée longue : passe aux jours au-delà de 24 h. */
export function fmtAge(sec: number): string {
  const s = Math.max(0, sec), d = Math.floor(s / 86400);
  return d ? `${d} j ${Math.floor((s % 86400) / 3600)} h` : fmtTime(s);
}
