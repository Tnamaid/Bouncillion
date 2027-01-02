import { describe, expect, it } from 'vitest';
import { D } from '../src/core/num';
import * as E from '../src/core/economy';
import { Journal, options } from '../src/core/journal';
import { deserialize, serialize } from '../src/core/save';

describe('journal', () => {
  it('compare les options sans toucher à la partie', () => {
    const s = E.newState(); s.money = D(100); s.maps[0].coins = [0, 0]; const before = serialize(s);
    const o = options(s); expect(serialize(s)).toBe(before);
    // Passer de 1 à 2 double les gains : 1,2/s de plus pour 15.
    expect(o.ups[0][0]).toBeCloseTo(Math.log10(15), 2); expect(10 ** o.ups[0][1]!).toBeCloseTo(15 / 1.2, 0);
    expect(o.merge![1]).not.toBeNull();
  });
  it("note l'attente, le contexte, et regroupe les achats enchaînés", () => {
    const s = E.newState(), j = new Journal(); s.money = D(1000); s.time = 10; j.watch(s, { coin: true }); s.time = 25;
    const buy = () => { const done = j.buying(s, 'coin', -1); if (E.buyCoin(s, 0)) done(); };
    buy(); s.time = 25.5; buy(); s.time = 40; buy();
    const e = j.d.cur.ev as any[]; expect(e.length).toBe(2); expect(e[0]).toMatchObject({ k: 'buy', b: 'coin', n: 2, wait: 15, had: 3 }); expect(e[1].n).toBe(1);
  });
  it('garde les niveaux du moment, même si la partie continue', () => { const s = E.newState(), j = new Journal(); j.tick(s, 1); s.maps[0].levels[0] = 99; expect((j.d.cur.ev[0] as any).maps[0].l[0]).toBe(1); });
  it('un achat refusé ne laisse pas de trace', () => { const s = E.newState(), j = new Journal(); j.buying(s, 'coin', -1); expect(j.d.cur.ev.length).toBe(0); });
  it('coupé, il ne note rien', () => { const s = E.newState(), j = new Journal(); j.on = false; j.add(s, 'x'); j.tick(s, 60); j.buying(s, 'coin', -1)(); expect(j.d.count).toBe(0); });
  it('découpe en blocs, survit au rechargement et à une nouvelle partie', () => {
    const s = E.newState(); let j = new Journal(); for (let i = 0; i < 650; i++) j.add(s, 'x', { i });
    j = new Journal(j.text()); expect(j.pending().map(c => c.ev.length)).toEqual([300, 300]); // le bloc en cours est renvoyé au prochain ajout
    const g = j.d.game; j.restart(); expect(j.d.game).not.toBe(g); expect(j.pending().map(c => [c.game, c.n])).toEqual([[g, 0], [g, 1], [g, 2]]);
  });
  it('un ajout pendant un envoi reste à envoyer', () => { const s = E.newState(), j = new Journal(); j.add(s, 'a'); const [c] = j.pending(); j.add(s, 'b'); j.sent(c, 1); expect(j.pending().length).toBe(1); j.sent(c, 2); expect(j.pending().length).toBe(0); });
  it('un journal abîmé ne bloque rien', () => { for (const t of ['x', 'null', '{}', '{"game":1}']) expect(new Journal(t).d.count).toBe(0); });
  it('garde le choix de suivi', () => { const s = E.newState(); s.track = false; expect(deserialize(serialize(s))!.track).toBe(false); });
});
