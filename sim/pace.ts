import { D, fmt, fmtTime } from '../src/core/num';
import { MAPS, TREE, TUNE } from '../src/core/content';
import * as E from '../src/core/economy';
import { Journal, type Buy } from '../src/core/journal';
import { writeFileSync } from 'node:fs';
/** Joueur simulé : 2 achats par seconde au plus, bons choix mais pas parfaits. */
if (process.env.TUNE) Object.assign(TUNE, JSON.parse(process.env.TUNE));
if (process.env.UNLOCK) process.env.UNLOCK.split(',').forEach((u, i) => { MAPS[i + 1].unlock = u; });
const s = E.newState(); const HOURS = +(process.argv[2] ?? 3);
const J = process.env.JOURNAL ? new Journal() : null; const all: unknown[] = [];
let lastG = D(8); let bestGain = D(0), since = 0, idleGap = 0, worstGap = 0, firstBuy = 0; const log = (m: string) => console.log(fmtTime(s.time).padEnd(12), m);
const critF = () => 1 + (0.01 + 0.02 * E.lv(s, 'f1')) * (9 + 5 * E.lv(s, 'f2'));
const comboF = (i: number) => 1 + ((i === 1 ? 2 : 0) + 0.5 * E.lv(s, 'f5')) * 0.6;
const rate = () => { let r = E.idleRate(s, s.current); r = r.add(E.mapRate(s, s.current).mul(critF() * comboF(s.current) * (1 + 0.08 * E.lv(s, 'p2')))); return r; };
let last = '';
for (let t = 0; t < HOURS * 3600; t++) {
  J?.tick(s, 1); if (J && J.d.queue.length) all.push(...J.d.queue.splice(0));
  s.time++; s.runTime++; E.earn(s, rate(), s.current); since++;
  let bought = false;
  const nm = E.nextMap(s);
  if (nm > 0 && E.unlockMap(s, nm)) { log(`map ${MAPS[nm].name} (prestiges ${s.refontes})`); bought = true; }
  // va sur la map la plus rentable
  let bm = 0, br = D(-1); s.maps.forEach((m, i) => { if (m.unlocked) { const r = E.mapRate(s, i); if (r.gt(br)) { br = r; bm = i; } } });
  s.current = bm;
  for (let a = 0; a < 2; a++) {
    // meilleur rapport gain / coût parmi tout ce qui est visible
    let pick: (() => unknown) | null = null, score = D(0), price = D(0); const base = rate();
    const um = E.nextMap(s); if (um > 0 && D(MAPS[um].unlock).sub(s.money).lt(base.mul(240))) break;
    s.maps.forEach((m, i) => {
      if (!m.unlocked) return;
      const test = (cost: any, kind: Buy, slot: number, act: () => unknown) => {
        const wait = D(cost).sub(s.money);
        if (wait.gt(base.mul(120))) return;
        const save = JSON.stringify([m.coins, m.levels, m.bought]), mo = s.money;
        s.money = D(cost).mul(2); act(); const g = rate().sub(base).div(cost); [m.coins, m.levels, m.bought] = JSON.parse(save); s.money = mo;
        if (g.gt(score)) { score = g; pick = () => { s.current = i; const done = J?.buying(s, kind, slot); act(); done?.(); }; price = D(cost); }
      };
      test(E.coinCost(s, i), 'coin', -1, () => E.buyCoin(s, i));
      if (E.mergePair(m)) test(E.mergeCost(s, i), 'merge', -1, () => { E.merge(s, i); });
      const k = E.nextSlot(m); if (k >= 0) test(E.slotCost(i, k), 'slot', k, () => E.buySlot(s, i));
      m.levels.forEach((l, q) => { if (l) test(E.upCost(s, i, q), 'up', q, () => E.upgrade(s, i, q)); });
    });
    if (pick && s.money.lt(price)) break; // il économise
    // une fusion peut être utile même si le gain immédiat est nul
    if (!pick) { break; }
    (pick as () => unknown)(); bought = true; if (!firstBuy) { firstBuy = t; log('premier achat'); }
  }
  if (bought) { worstGap = Math.max(worstGap, idleGap); idleGap = 0; } else idleGap++;
  const g = E.refonteGain(s);
  // refait quand le gain par minute baisse nettement
  const pm = g.div(s.runTime);
  if (pm.gt(bestGain)) { bestGain = pm; since = 0; }
  if (g.gte(lastG.mul(1.5)) && s.runTime > 900 && since > 120) {
    if (true) log(`prestige ${s.refontes + 1} : +${fmt(g)} jetons, gagné ${fmt(s.run)}, attente max ${worstGap} s`);
    lastG = g; E.refonte(s); bestGain = D(0); since = 0; worstGap = idleGap = 0;
    for (let c = 0; c < 500; c++) { const o = TREE.filter(x => E.nodeBuyable(s, x.id)).sort((a, b) => E.nodeCost(s, a.id).cmp(E.nodeCost(s, b.id)))[0]; if (!o) break; E.buyNode(s, o.id); }
  }
  if (t % 3600 === 1800 || [60, 180, 300, 600, 900].includes(t)) log(`… argent/s ${fmt(rate())}, niveaux ${s.maps.filter(m => m.unlocked).map(E.mapLevel)}, pièces ${s.maps.filter(m => m.unlocked).map(m => m.coins.length)} (rang ${Math.max(...s.maps[0].coins) + 1}), prestiges ${s.refontes}, nœuds ${Object.keys(s.tree).length}, 1re refonte dispo ${fmt(g)}`);
}

if (J) { all.push(J.d.cur); writeFileSync(process.env.JOURNAL!, JSON.stringify(all)); }
