import { describe, expect, it } from 'vitest';
import { D, fmt, fmtAge, suffix } from '../src/core/num';
import { MAPS, TREE, NODE } from '../src/core/content';
import * as E from '../src/core/economy';
import { deserialize, offline, serialize } from '../src/core/save';

const rich = () => { const s = E.newState(); s.money = D('1e200'); return s; };

describe('nombres', () => {
  it('affiche les suffixes', () => {
    expect(fmt(D(999))).toBe('999'); expect(fmt(D(1234))).toBe('1,23\u00a0K'); expect(fmt(D(12.5))).toBe('12,5');
    expect(fmt(D(1e15))).toBe('1,00\u00a0aa'); expect(fmt(D(1e18))).toBe('1,00\u00a0ab');
    expect(suffix(4 + 26 * 26)).toBe('zz'); expect(suffix(5 + 26 * 26)).toBe('aaa');
  });
  it('dépasse 1e308 sans Infinity ni NaN', () => {
    const n = D('1e400').mul('1e400'); expect(n.e).toBe(800);
    expect(fmt(n)).not.toMatch(/NaN|Inf/);
    const s = E.newState(); s.maps[0].coins = [3000]; s.maps[0].levels[0] = 20000;
    expect(fmt(E.mapRate(s, 0))).not.toMatch(/NaN|Inf/);
  });
});

describe('économie', () => {
  it('refuse un achat trop cher', () => { const s = E.newState(); expect(E.buyCoin(s, 0)).toBe(false); expect(s.maps[0].coins).toEqual([0]); });
  it('fusionne deux pièces identiques en une du rang supérieur', () => {
    const s = rich(); s.maps[0].coins = [2, 0, 1, 0];
    expect(E.merge(s, 0)).toEqual([1, 3]); expect(s.maps[0].coins).toEqual([2, 1, 1]);
    expect(E.coinValue(1).gt(E.coinValue(0).mul(2))).toBe(true);
  });
  it('pose les trampolines un par un', () => {
    const s = rich(); expect(E.buySlot(s, 0)).toBe(1); expect(E.buySlot(s, 0)).toBe(2);
    for (let i = 0; i < 20; i++) E.buySlot(s, 0);
    expect(E.nextSlot(s.maps[0])).toBe(-1); expect(E.buySlot(s, 0)).toBe(-1);
  });
  it('+2 % par niveau et ×2 tous les 100 niveaux', () => {
    expect(E.givenBonus(10).toNumber()).toBeCloseTo(1.2); expect(E.givenBonus(99).toNumber()).toBeCloseTo(2.98); expect(E.givenBonus(100).toNumber()).toBeCloseTo(6);
  });
  it("une map aide les autres mais pas elle-même", () => {
    const s = rich(); s.maps[1].unlocked = true;
    const own = E.receivedBonus(s, 1), other = E.receivedBonus(s, 0);
    s.maps[1].levels[0] = 30;
    expect(E.receivedBonus(s, 1).eq(own)).toBe(true); expect(E.receivedBonus(s, 0).gt(other)).toBe(true);
  });
  it('débloque les maps dans l’ordre', () => {
    const s = rich(); expect(E.unlockMap(s, 2)).toBe(false); expect(E.unlockMap(s, 1)).toBe(true); expect(E.unlockMap(s, 2)).toBe(true);
  });
  it('aucun maximum de pièces, mais un prix qui grimpe quand le contenant se remplit', () => {
    const s = rich(); s.maps[0].coins = Array(150).fill(0); expect(E.buyCoin(s, 0)).toBe(true); expect(s.maps[0].coins.length).toBe(151);
    expect(E.crowding(10).toNumber()).toBeLessThan(1.01); expect(E.crowding(200).gt(1e15)).toBe(true);
  });
  it('les niveaux des pièces se suivent : 3 d’écart au plus', () => {
    const s = rich(); s.maps[0].coins = [6, 6, 3]; E.merge(s, 0); expect(s.maps[0].coins).toEqual([7, 4]);
    E.buyCoin(s, 0); expect(s.maps[0].coins).toEqual([7, 4, 4]);
    s.maps[0].coins = [5, 5]; E.merge(s, 0); expect(s.maps[0].coins).toEqual([6]);
  });
  it('fusionner fait baisser le prix de la prochaine pièce', () => {
    const s = rich(); s.maps[0].coins = Array(120).fill(0); const c = E.coinCost(s, 0); E.merge(s, 0); expect(E.coinCost(s, 0).lt(c)).toBe(true);
  });
});

describe('arbre et prestige', () => {
  it('a 30 nœuds, deux gros et une fin sans limite par branche', () => {
    expect(TREE.length).toBe(30);
    for (const b of ['physique', 'fortune', 'auto']) {
      const t = TREE.filter(x => x.branch === b);
      expect(t.filter(x => x.big).length).toBe(2); expect(t.filter(x => x.max === Infinity).length).toBe(1);
    }
    for (const x of TREE) for (const r of x.req) expect(NODE[r].branch).toBe(x.branch);
  });
  it('exige un parent', () => {
    const s = E.newState(); s.tokens = D(1e6); expect(E.buyNode(s, 'p2')).toBe(false);
    expect(E.buyNode(s, 'p1')).toBe(true); expect(E.buyNode(s, 'p2')).toBe(true);
  });
  it('garde maps et arbre, remet le reste à zéro', () => {
    const s = rich(); E.unlockMap(s, 1); E.buySlot(s, 0); s.tree.p1 = 2; s.run = D(1e20);
    const g = E.refonteGain(s); expect(E.refonte(s)).toBe(true);
    expect(s.tokens.eq(g)).toBe(true); expect(s.money.eq(0)).toBe(true); expect(s.maps[1].unlocked).toBe(true);
    expect(s.tree.p1).toBe(2); expect(E.mapLevel(s.maps[0])).toBe(1); expect(E.refonte(s)).toBe(false);
  });
  it('attendre rapporte davantage', () => {
    const s = E.newState(); s.run = D(1e14); const a = E.refonteGain(s); s.run = D(1e30); expect(E.refonteGain(s).gt(a)).toBe(true);
    s.run = E.refonteFrom(s).mul(1.01); expect(E.refonteGain(s).eq(1)).toBe(true); s.run = E.refonteFrom(s).mul(0.9); expect(E.refonteGain(s).eq(0)).toBe(true);
    s.run = D(0); expect(E.refonteGain(s).eq(0)).toBe(true); s.run = D('1e900'); expect(E.refonteGain(s).lt(1e5)).toBe(true);
  });
  it("l'automatisation garde les trois quarts de l'argent", () => {
    const s = E.newState(); s.tree.a1 = 1; s.money = E.coinCost(s, 0).mul(3); expect(E.autoStep(s)).toEqual([]);
    s.money = E.coinCost(s, 0).mul(4); expect(E.autoStep(s).length).toBe(1);
  });
});

describe('stats par map', () => {
  it("compte l'argent de chaque map et le garde après un prestige", () => {
    const s = rich(); E.unlockMap(s, 1); s.current = 0; const before = s.run;
    E.earn(s, D(50), 0); const g = E.earnIdle(s, 0, 10);
    expect(s.maps[0].earned.eq(50)).toBe(true); expect(s.maps[1].earned.eq(g)).toBe(true); expect(g.gt(0)).toBe(true);
    expect(s.run.eq(before.add(50).add(g))).toBe(true);
    s.maps[1].since = 123; s.run = D(1e20); E.refonte(s);
    expect(s.maps[1].earned.eq(g)).toBe(true); expect(s.maps[1].since).toBe(123);
  });
  it('une ancienne partie sans ces stats se charge', () => {
    const o = JSON.parse(serialize(rich())); o.time = 600; for (const m of o.maps) { delete m.earned; delete m.since; }
    const s = deserialize(JSON.stringify(o))!; expect(s.maps[0].earned.eq(0)).toBe(true);
    expect(Math.abs(Date.now() - s.maps[0].since - 600e3)).toBeLessThan(2000);
  });
  it('affiche les durées', () => { expect(fmtAge(-5)).toBe('0 s'); expect(fmtAge(90000)).toBe('1 j 1 h'); });
});

describe('sauvegarde', () => {
  it('fait un aller-retour', () => {
    const s = rich(); s.money = D('1.5e500'); E.unlockMap(s, 1); s.tree.p1 = 3; s.maps[1].coins = [4, 2]; s.current = 1;
    const r = deserialize(serialize(s))!;
    expect(r.money.eq(s.money)).toBe(true); expect(r.maps).toEqual(s.maps); expect(r.tree).toEqual(s.tree); expect(r.current).toBe(1);
  });
  it('survit à des données abîmées', () => {
    for (const t of [null, '', 'x', '{}', '[]', 'null', '{"v":2}']) expect(deserialize(t)).toBeNull();
    const r = deserialize('{"v":1,"money":"abc","current":9,"tree":{"zz":3,"p2":99,"constructor":1},"maps":[{"coins":["a",null,-4],"levels":[-1,"x"],"eff":"n"},null]}')!;
    expect(r.money.eq(0)).toBe(true); expect(r.current).toBe(0); expect(r.tree).toEqual({ p2: 5 });
    expect(r.maps[0].coins).toEqual([0]); expect(r.maps[0].levels[0]).toBe(1); expect(r.maps.length).toBe(MAPS.length);
  });
  it('horloge reculée : aucun gain ni perte', () => {
    const s = E.newState(); s.seen = 1e6; expect(offline(s, 5e5).gain.eq(0)).toBe(true); expect(s.money.eq(0)).toBe(true);
  });
  it('plafonne à 8 h, à 50 % du rendement', () => {
    const s = E.newState(); s.seen = 0; const r = offline(s, 1e12);
    expect(r.sec).toBe(8 * 3600); expect(r.gain.toNumber()).toBeCloseTo(0.6 * 0.5 * 8 * 3600, 3);
  });
});
