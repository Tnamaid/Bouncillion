import { D, Decimal } from './num';
import { MAPS, NODE, TREE, TUNE as T } from './content';

export interface MapState {
  unlocked: boolean;
  coins: number[];   // rang de chaque pièce
  bought: number;    // pièces achetées depuis le prestige
  levels: number[];  // niveau de chaque trampoline, 0 = pas encore posé
  eff: number;       // rebonds payés par pièce et par seconde, mesurés
  earned: D;         // argent rapporté par cette map depuis son déblocage
  since: number;     // date du déblocage
}
export type AutoKey = 'coin' | 'merge' | 'up' | 'slot';
export interface State {
  v: 1;
  money: D; run: D; best: D;
  tokens: D; tree: Record<string, number>;
  maps: MapState[]; current: number;
  refontes: number; time: number; runTime: number;
  auto: Record<AutoKey, boolean>;
  sound: boolean; calm: boolean; track: boolean;
  seen: number;
}

export const freshMap = (i: number, unlocked: boolean): MapState => ({
  unlocked, coins: [0], bought: 0, levels: MAPS[i].slotCosts.map((_, k) => (k === 0 ? 1 : 0)), eff: T.hitsPerCoin, earned: D(0), since: Date.now(),
});
export const newState = (): State => ({
  v: 1, money: D(0), run: D(0), best: D(0), tokens: D(0), tree: {},
  maps: MAPS.map((_, i) => freshMap(i, i === 0)), current: 0,
  refontes: 0, time: 0, runTime: 0,
  auto: { coin: true, merge: true, up: true, slot: true },
  sound: true, calm: false, track: true, seen: Date.now(),
});

export const lv = (s: State, id: string): number => s.tree[id] ?? 0;

// ── Gains ────────────────────────────────────────────────────────────────
export const coinValue = (rank: number): D => Decimal.pow(T.coinValueGrowth, rank);
/** Puissance d'un trampoline : linéaire, avec ×2 tous les 5 niveaux. */
export const power = (slot: number, level: number): D =>
  level <= 0 ? D(0) : Decimal.pow(2, Math.floor(level / T.powerStep)).mul(level * T.slotPower ** slot);

export const mapLevel = (m: MapState): number => m.levels.reduce((a, b) => a + b, 0);
/** Bonus qu'une map de ce niveau donne aux autres. */
export const givenBonus = (level: number): D =>
  Decimal.pow(2, Math.floor(level / T.milestone)).mul(1 + T.bonusPerLevel * level);
export function receivedBonus(s: State, i: number): D {
  let b = D(1);
  s.maps.forEach((m, k) => { if (k !== i && m.unlocked) b = b.mul(givenBonus(mapLevel(m))); });
  return b;
}
export const treeMult = (s: State): D =>
  Decimal.pow(1.25, lv(s, 'p1')).mul(Decimal.pow(2, lv(s, 'p10') + lv(s, 'f10') + lv(s, 'a10')));

/** Gain normal d'un rebond, hors critique, combo et effets du moment. */
export const mapMult = (s: State, i: number): D => receivedBonus(s, i).mul(treeMult(s)).mul(MAPS[i].value);
export const hitGain = (s: State, i: number, rank: number, slot: number, mult = mapMult(s, i)): D =>
  coinValue(rank).mul(power(slot, s.maps[i].levels[slot])).mul(mult);

/** Gain par seconde si chaque pièce faisait un rebond payé par seconde. */
export function perHitSecond(s: State, i: number): D {
  const m = s.maps[i];
  const placed = m.levels.filter(l => l > 0).length;
  let c = D(0), p = D(0);
  for (const r of m.coins) c = c.add(coinValue(r));
  m.levels.forEach((l, k) => { p = p.add(power(k, l)); });
  return c.mul(p).div(placed).mul(mapMult(s, i));
}
export const mapRate = (s: State, i: number): D => perHitSecond(s, i).mul(s.maps[i].eff);
export const leftShare = (s: State): number => T.leftRate + 0.1 * lv(s, 'a4');
/** Production des maps non affichées. */
export function idleRate(s: State, except: number | null): D {
  let r = D(0);
  s.maps.forEach((m, i) => { if (m.unlocked && i !== except) r = r.add(mapRate(s, i).mul(leftShare(s))); });
  return r;
}
/** Gain attribué à une map. */
export function earn(s: State, n: D, map: number): void {
  s.maps[map].earned = s.maps[map].earned.add(n);
  s.money = s.money.add(n); s.run = s.run.add(n);
  if (s.money.gt(s.best)) s.best = s.money;
}

/** Fait produire les maps non affichées pendant `sec` secondes. */
export function earnIdle(s: State, except: number | null, sec: number): D {
  let total = D(0);
  const gains = s.maps.map((m, i) => (m.unlocked && i !== except ? mapRate(s, i).mul(leftShare(s) * sec) : D(0)));
  gains.forEach((g, i) => { if (g.gt(0)) { earn(s, g, i); total = total.add(g); } });
  return total;
}

// ── Achats ───────────────────────────────────────────────────────────────
/** Rang le plus faible permis : les pièces en jeu se suivent toujours. */
export const lowestRank = (m: MapState): number => Math.max(0, m.coins.reduce((a, b) => Math.max(a, b), 0) - T.coinGap);
export const newCoinRank = (m: MapState): number => Math.max(lowestRank(m), Math.floor(m.bought / T.coinsPerRank));
/** Remonte les pièces trop loin derrière la meilleure. */
export function tighten(m: MapState): void { const lo = lowestRank(m); m.coins = m.coins.map(r => Math.max(r, lo)); }
const baseCoinCost = (s: State, i: number): D => {
  const n = s.maps[i].bought;
  return Decimal.pow(T.coinCostGrowth, n).mul(Decimal.pow(T.coinCostAccel, n * n)).mul(T.coinCost * MAPS[i].cost * 0.85 ** lv(s, 'p9'));
};
/** Pas de maximum : le prix s'envole à mesure que le contenant se remplit. */
export const crowding = (n: number): D => Decimal.exp((n / T.crowd) ** 3);
export const coinCost = (s: State, i: number): D => {
  return baseCoinCost(s, i).mul(crowding(s.maps[i].coins.length)).ceil();
};
const pay = (s: State, c: D): boolean => {
  if (s.money.lt(c)) return false;
  s.money = s.money.sub(c); return true;
};
/** La plus petite paire de pièces identiques, ou null. */
export function mergePair(m: MapState): [number, number] | null {
  const seen = new Map<number, number>();
  let best: [number, number] | null = null;
  m.coins.forEach((r, k) => {
    const o = seen.get(r);
    if (o === undefined) seen.set(r, k);
    else if (!best || r < m.coins[best[0]]) best = [o, k];
  });
  return best;
}
export function buyCoin(s: State, i: number): boolean {
  const m = s.maps[i], rank = newCoinRank(m);
  if (!pay(s, coinCost(s, i))) return false;
  m.bought++; m.coins.push(rank); tighten(m); return true;
}
/** Fusionner ne subit pas la foule : c'est le moyen de refaire de la place. */
export const mergeCost = (s: State, i: number): D => baseCoinCost(s, i).mul(T.mergeCostShare).ceil();
/** Fusionne et rend [indice gardé, indice retiré]. */
export function merge(s: State, i: number): [number, number] | null {
  const m = s.maps[i], p = mergePair(m);
  if (!p || !pay(s, mergeCost(s, i))) return null;
  m.coins[p[0]]++;
  m.coins.splice(p[1], 1);
  tighten(m);
  return p;
}
export const nextSlot = (m: MapState): number => m.levels.indexOf(0);
export const slotCost = (i: number, k: number): D => D(MAPS[i].slotCosts[k]).mul(MAPS[i].cost * T.slotScale);
export function buySlot(s: State, i: number): number {
  const m = s.maps[i], k = nextSlot(m);
  if (k < 0 || !pay(s, slotCost(i, k))) return -1;
  m.levels[k] = 1; return k;
}
export const upCost = (s: State, i: number, k: number): D => {
  const l = s.maps[i].levels[k];
  return Decimal.pow(T.upGrowth, l - 1).mul(Decimal.pow(T.upAccel, (l - 1) ** 2))
    .mul(T.upCost * MAPS[i].cost * T.slotUp ** k * 0.92 ** lv(s, 'p6')).ceil();
};
export function upgrade(s: State, i: number, k: number): boolean {
  if (!s.maps[i].levels[k] || !pay(s, upCost(s, i, k))) return false;
  s.maps[i].levels[k]++; return true;
}
export function cheapest(s: State, i: number): number {
  let b = 0, c: D | null = null;
  s.maps[i].levels.forEach((l, k) => { if (l) { const u = upCost(s, i, k); if (!c || u.lt(c)) { c = u; b = k; } } });
  return b;
}

// ── Maps ─────────────────────────────────────────────────────────────────
export const nextMap = (s: State): number => s.maps.findIndex(m => !m.unlocked);
export function unlockMap(s: State, i: number): boolean {
  if (i !== nextMap(s) || !pay(s, D(MAPS[i].unlock))) return false;
  s.maps[i].unlocked = true; s.maps[i].since = Date.now(); return true;
}

// ── Arbre ────────────────────────────────────────────────────────────────
export const nodeCost = (s: State, id: string): D => Decimal.pow(NODE[id].growth, lv(s, id)).mul(NODE[id].cost).ceil();
/** Un nœud s'ouvre dès qu'un de ses parents a un niveau. */
export const nodeOpen = (s: State, id: string): boolean => {
  const r = NODE[id].req; return !r.length || r.some(q => lv(s, q) > 0);
};
export const nodeBuyable = (s: State, id: string): boolean =>
  nodeOpen(s, id) && lv(s, id) < NODE[id].max && s.tokens.gte(nodeCost(s, id));
export function buyNode(s: State, id: string): boolean {
  if (!nodeBuyable(s, id)) return false;
  s.tokens = s.tokens.sub(nodeCost(s, id));
  s.tree[id] = lv(s, id) + 1; return true;
}
export const anyNode = (s: State): boolean => TREE.some(x => nodeBuyable(s, x.id));

// ── Prestige ──────────────────────────────────────────────────────────────
export function refonteGain(s: State): D {
  const over = s.run.lte(1) ? 0 : s.run.log10() - T.tokenFrom;
  return over <= 0 ? D(0) : D(over ** T.tokenPow * T.tokenMul * (1 + 0.15 * lv(s, 'f9'))).floor();
}
/** Gain à atteindre pour obtenir un premier jeton. */
export const refonteFrom = (s: State): D =>
  Decimal.pow(10, T.tokenFrom + (1 / (T.tokenMul * (1 + 0.15 * lv(s, 'f9')))) ** (1 / T.tokenPow));
export function refonte(s: State): boolean {
  const g = refonteGain(s);
  if (g.lt(1)) return false;
  s.tokens = s.tokens.add(g);
  s.maps = s.maps.map((m, i) => {
    const f = freshMap(i, m.unlocked);
    if (lv(s, 'a8')) f.levels = m.levels.map((l, k) => Math.max(k === 0 ? 1 : 0, Math.floor(l * 0.2)));
    f.eff = m.eff; f.earned = m.earned; f.since = m.since;
    return f;
  });
  const start = lv(s, 'a9');
  s.money = start ? Decimal.pow(T.startBoost, start) : D(0);
  s.run = D(0); s.runTime = 0; s.refontes++;
  return true;
}

// ── Automatisation ───────────────────────────────────────────────────────
export interface AutoEvent { map: number; type: AutoKey; slot?: number }
/** Une passe. Chaque achat dépense au plus un quart de l'argent, pour laisser de quoi choisir. */
export function autoStep(s: State): AutoEvent[] {
  const out: AutoEvent[] = [];
  const can = (c: D) => s.money.gte(c.mul(4));
  const list = lv(s, 'a7') ? s.maps.map((_, i) => i).filter(i => s.maps[i].unlocked) : [s.current];
  for (const i of list) {
    const m = s.maps[i];
    if (lv(s, 'a5') && s.auto.slot) { const k = nextSlot(m); if (k >= 0 && can(slotCost(i, k)) && buySlot(s, i) >= 0) out.push({ map: i, type: 'slot', slot: k }); }
    if (lv(s, 'a1') && s.auto.coin && can(coinCost(s, i)) && buyCoin(s, i)) out.push({ map: i, type: 'coin' });
    if (lv(s, 'a2') && s.auto.merge && m.coins.length >= T.autoMergeAt && can(mergeCost(s, i)) && merge(s, i)) out.push({ map: i, type: 'merge' });
    if (lv(s, 'a3') && s.auto.up) for (let n = 0; n < 3; n++) {
      const k = cheapest(s, i);
      if (!can(upCost(s, i, k)) || !upgrade(s, i, k)) break;
      out.push({ map: i, type: 'up', slot: k });
    }
  }
  return out;
}
