import { readFileSync } from 'node:fs';
import { fmtTime } from '../src/core/num';
import type { Event, Worth } from '../src/core/journal';
/** Lit un ou plusieurs journaux (documents de la base, un par ligne, ou texte copié) et résume une partie. */
type Doc = { game: string; n: number; ev: Event[] };
const docs: Doc[] = [];
const take = (o: any) => {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(take); return; }
  if (o.data) { take(o.data); return; }
  if (o.cur) { take(o.queue); take(o.cur); return; }
  if (o.game && o.ev) docs.push({ game: o.game, n: o.n, ev: typeof o.ev === 'string' ? JSON.parse(o.ev) : o.ev });
};
for (const f of process.argv.slice(2)) { const t = readFileSync(f, 'utf8'); try { take(JSON.parse(t)); } catch { for (const l of t.split('\n')) { try { take(JSON.parse(l)); } catch { /* autre ligne */ } } } }
const med = (a: number[]) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const NAME: Record<string, string> = { coin: 'Pièce', merge: 'Fusion', slot: 'Nouveau trampoline', cheap: 'Améliorer moins cher', up: 'Améliorer choisi' };
const sec = (l: number) => (Number.isFinite(l) ? (l > 9 ? `10^${l.toFixed(0)} s` : fmtTime(10 ** l)) : '?');

for (const game of new Set(docs.map(d => d.game))) {
  const ev = docs.filter(d => d.game === game).sort((a, b) => a.n - b.n).flatMap(d => d.ev);
  const buys = ev.filter(e => e.k === 'buy') as any[], snaps = ev.filter(e => e.k === 'snap') as any[];
  console.log(`\n=== Partie ${game} : ${ev.length} événements, de ${fmtTime(ev[0].t)} à ${fmtTime(ev[ev.length - 1].t)}`);
  console.log('\nÉtapes'); for (const e of ev as any[]) {
    if (e.k === 'unlock') console.log(`  ${fmtTime(e.t)} : map ${e.m + 1} débloquée`);
    if (e.k === 'prestige') console.log(`  ${fmtTime(e.t)} : prestige après ${fmtTime(e.sec)}, jetons 10^${e.gain}`);
    if (e.k === 'away') console.log(`  ${fmtTime(e.t)} : absence ${fmtTime(e.sec)}, gain 10^${e.gain}`);
  }
  console.log('\nAchats            fois   total  attente  part dépensée  remboursé en');
  const own = (b: any): Worth | undefined => (b.b === 'cheap' || b.b === 'up' ? b.o.ups[b.slot] : b.o[b.b]);
  for (const k of Object.keys(NAME)) {
    const l = buys.filter(b => b.b === k); if (!l.length) { console.log(`  ${NAME[k].padEnd(22)} jamais`); continue; }
    console.log(`  ${NAME[k].padEnd(22)} ${String(l.length).padStart(4)} ${String(l.reduce((a, b) => a + b.n, 0)).padStart(6)} ${fmtTime(med(l.map(b => b.wait))).padStart(7)} ${(100 * med(l.map(b => 10 ** (own(b)![0] - b.had)))).toFixed(0).padStart(8)} % ${sec(med(l.map(b => own(b)![1] ?? NaN))).padStart(14)}`);
  }
  // Même prix : chaque option comparée à la pièce, rapportée au temps de remboursement.
  console.log('\nRentabilité par rapport à la pièce (×2 = deux fois plus rentable), par tranche de temps');
  const T = ev[ev.length - 1].t, parts = 4, t0 = ev[0].t;
  for (let p = 0; p < parts; p++) {
    const l = buys.filter(b => b.t >= t0 + ((T - t0) * p) / parts && b.t <= t0 + ((T - t0) * (p + 1)) / parts); if (!l.length) continue;
    const rel = (f: (b: any) => number | null | undefined) => { const x = med(l.map(b => { const v = f(b), c = b.o.coin[1]; return v == null || c == null ? NaN : c - v; })); return Number.isFinite(x) ? `×${(10 ** x).toPrecision(2)}` : '-'; };
    const best = (b: any) => Math.min(...Object.values(b.o.ups as Record<string, Worth>).map(u => u[1] ?? Infinity)), worst = (b: any) => Math.max(...Object.values(b.o.ups as Record<string, Worth>).map(u => u[1] ?? -Infinity));
    console.log(`  ${fmtTime(t0 + ((T - t0) * p) / parts)} : fusion ${rel(b => b.o.merge?.[1])}, nouveau trampoline ${rel(b => b.o.slot?.[1])}, meilleur trampoline ${rel(best)}, pire trampoline ${rel(worst)}`);
  }
  const good = buys.filter(b => { const all = [b.o.coin, b.o.merge, b.o.slot, ...Object.values(b.o.ups)].filter((w: any) => w && w[1] != null && w[0] <= b.had) as Worth[]; const v = own(b)?.[1]; return v != null && v <= Math.min(...all.map(w => w[1]!)) + 0.1; }).length;
  console.log(`\nAchat le plus rentable parmi les abordables : ${buys.length ? Math.round((100 * good) / buys.length) : 0} % des fois`);
  const gaps = buys.slice(1).map((b, i) => ({ t: buys[i].t, d: b.t - buys[i].t })).sort((a, b) => b.d - a.d).slice(0, 5);
  console.log('Plus longues pauses entre achats : ' + gaps.map(g => `${fmtTime(g.d)} à ${fmtTime(g.t)}`).join(', '));
  console.log('\nProgression (log10)   argent  gain/s prévu  réel  pièces (meilleure)  niveaux par map');
  const step = Math.max(1, Math.floor(snaps.length / 15));
  for (let i = 0; i < snaps.length; i += step) { const s = snaps[i]; console.log(`  ${fmtTime(s.t).padEnd(12)} ${String(s.money).padStart(8)} ${String(s.rate).padStart(8)} ${String(s.real ?? '-').padStart(8)}   ${s.maps.map((m: any) => `${m.c} (${m.top})`).join(', ')}   ${s.maps.map((m: any) => m.l.reduce((a: number, b: number) => a + b, 0)).join(', ')}`); }
}
