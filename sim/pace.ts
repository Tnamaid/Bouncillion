import { D, fmt, fmtTime } from '../src/core/num';
import { MAPS, TREE, TUNE } from '../src/core/content';
import * as E from '../src/core/economy';
/**
 * Joueur simulé, calqué sur une vraie partie suivie : il garde le doigt appuyé, dépense dès qu'il peut,
 * fusionne souvent, tourne entre ses maps et débloque la suivante aussitôt.
 * Réglage : CIBLES='10,35,90,180' fixe les prix des maps pour qu'elles s'ouvrent à ces minutes-là.
 * Essais : TUNE='{"upGrowth":1.5}' MAPS='[[coût,valeur,"déblocage"],…]' npm run pace -- heures
 */
if (process.env.TUNE) Object.assign(TUNE, JSON.parse(process.env.TUNE));
if (process.env.MAPS) (JSON.parse(process.env.MAPS) as [number, number, string][]).forEach(([c, v, u], i) => Object.assign(MAPS[i], { cost: c, value: v, unlock: u }));
const AIM = process.env.CIBLES?.split(',').map(Number), SHARE = +(process.env.PART ?? 1000), BACK = +(process.env.RETOUR ?? 20);
if (AIM) MAPS.forEach((m, i) => { if (i) m.unlock = '1e9999'; });
const HOURS = +(process.argv[2] ?? 4), s = E.newState();
const SPECIAL = [1, 2.6, 1.8, 1.3, 1.2]; // effet moyen de la règle de chaque map, mesuré
const log = (m: string) => console.log(fmtTime(s.time).padEnd(11), m);
/** Rendement d'une map : plus de trampolines, plus de rebonds ; critiques, pièces rares et combos de l'arbre. */
function eff(i: number): number {
  const m = s.maps[i], l = (id: string) => E.lv(s, id), full = m.levels.filter(x => x).length / m.levels.length;
  const cf = 10 + 5 * l('f2'), crit = 1 + (0.01 + 0.02 * l('f1')) * (cf * (1 + 0.1 * l('f4') * cf) - 1);
  const rareTime = Math.min(0.5, 0.02 * (1 + 0.5 * l('f3')) * (i === 4 ? 5 : 1)) + (l('f8') ? 0.1 : 0);
  return (0.62 + full) * SPECIAL[i] * crit * (1 + rareTime * (19 + 10 * l('f6'))) * (1 + 0.4 * l('f5')) * (1 + 0.08 * l('p2')) * (l('p7') ? 1.3 : 1) * (l('p8') ? 1.8 : 1);
}
let stay = 0, peak = D(0), since = 0, gap = 0, worst = 0, buys = 0; const tokens: number[] = [];
for (let t = 0; t < HOURS * 3600; t++) {
  s.time++; s.runTime++;
  s.maps.forEach((m, i) => { m.eff = eff(i); });
  E.earn(s, E.mapRate(s, s.current), s.current); E.earnIdle(s, s.current, 1);
  let n = 0;
  const nm = E.nextMap(s);
  if (AIM && nm > 0 && MAPS[nm].unlock === '1e9999' && s.time >= AIM[nm - 1] * 60) {
    // Prix = deux fois le record ; premiers achats = une petite part de ce prix, remboursés en BACK secondes.
    const two = (x: D) => +`${x.mantissa.toFixed(0)}e${x.e}`, U = s.best.mul(2); MAPS[nm].unlock = `${U.mantissa.toFixed(0)}e${U.e}`; MAPS[nm].cost = two(U.div(SHARE * TUNE.coinCost));
    MAPS[nm].value = 1; MAPS[nm].value = two(E.coinCost(s, nm).div(E.mapMult(s, nm).mul(0.7 * SPECIAL[nm] * BACK)));
  }
  if (nm > 0 && E.unlockMap(s, nm)) { log(`map ${nm + 1} débloquée (prestiges ${s.refontes}, gains/s ${fmt(E.mapRate(s, s.current).add(E.idleRate(s, s.current)))})`); s.current = nm; stay = 0; n++; }
  if (++stay > 25) { stay = 0; const open = s.maps.filter(m => m.unlocked).length; s.current = (s.current + open - 1) % open; }
  const i = s.current;
  for (let a = 0; a < +(process.env.ACHATS ?? 14); a++) {
    let ok = false;
    if (E.nextSlot(s.maps[i]) >= 0 && E.buySlot(s, i) >= 0) ok = true;
    else if (a % 3 === 0 && E.buyCoin(s, i)) ok = true;
    else if (a % 3 === 1 && s.maps[i].coins.length > 5 && E.merge(s, i)) ok = true;
    else if (E.upgrade(s, i, E.cheapest(s, i))) ok = true;
    if (ok) n++;
  }
  for (let k = 0; k < 4; k++) E.autoStep(s);
  buys += n; if (n) { worst = Math.max(worst, gap); gap = 0; } else gap++;
  const g = E.refonteGain(s), pm = g.div(s.runTime + 60);
  if (pm.gt(peak)) { peak = pm; since = 0; } else since++;
  if (g.gte(8) && since > 120 && g.gte((tokens.at(-1) ?? 0) * 1.1)) {
    log(`prestige ${s.refontes + 1} après ${fmtTime(s.runTime)} : +${fmt(g)} jetons, gagné ${fmt(s.run)}, pause max ${fmtTime(worst)}`);
    tokens.push(g.toNumber()); E.refonte(s); peak = D(0); since = worst = gap = 0;
    for (;;) { const o = TREE.filter(x => E.nodeBuyable(s, x.id)).sort((a, b) => E.nodeCost(s, a.id).cmp(E.nodeCost(s, b.id)))[0]; if (!o) break; E.buyNode(s, o.id); }
  }
  if ([60, 180, 300, 600].includes(t) || t % 1800 === 900) log(`… gains/s ${fmt(E.mapRate(s, i).add(E.idleRate(s, i)))}, niveaux ${s.maps.filter(m => m.unlocked).map(E.mapLevel)}, pièces ${s.maps.filter(m => m.unlocked).map(m => `${m.coins.length} (${Math.max(...m.coins) + 1})`)}, nœuds ${Object.keys(s.tree).length}, achats ${buys}`);
}

if (AIM) console.log('MAPS', JSON.stringify(MAPS.map(m => [m.cost, m.value, m.unlock])));
