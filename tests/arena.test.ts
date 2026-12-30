import { describe, expect, it } from 'vitest';
import { Arena } from '../src/physics/arena';
import { SHAPES } from '../src/physics/shapes';
import { MAPS } from '../src/core/content';

describe.each(MAPS.map((m, i) => [m.name, i] as const))('%s', (name, i) => {
  it('a un emplacement par coût', () => { expect(SHAPES[i].slots.length).toBe(MAPS[i].slotCosts.length); });
  for (const [label, pads, coins] of [['1 trampoline, 1 pièce', 1, 1], ['1 trampoline, 10 pièces', 1, 10], ['3 trampolines', 3, 10], ['tout, 40 pièces', 99, 40], ['tout, 150 pièces', 99, 150], ['tout, 300 pièces', 99, 300]] as const)
    it(`${label} : rebondit sans perdre de pièce`, { timeout: 20000 }, () => {
      const hits = SHAPES[i].slots.map(() => 0); let resp = 0, exits = 0, worst = 0;
      const a = new Arena(i, { hit: (_, k) => { hits[k]++; }, respawn: () => { resp++; }, exit: () => { exits++; } });
      a.setPads(SHAPES[i].slots.map((_, k) => k < pads));
      for (let k = 0; k < coins; k++) a.add(0);
      const t0 = performance.now(), T = coins > 200 ? 10 : coins > 100 ? 20 : 90;
      for (let f = 0; f < T * 60; f++) { a.step(1 / 60); for (const c of a.coins) worst = Math.max(worst, c.dry); }
      const rate = hits.reduce((x, y) => x + y, 0) / T / coins;
      console.log(name, label, 'rebonds/pièce/s', rate.toFixed(2), 'réapparitions/pièce/min', (resp / coins / T * 60).toFixed(1), 'sorties/pièce/min', (exits / coins / T * 60).toFixed(1), 'ms/s', ((performance.now() - t0) / T).toFixed(1), hits.join(' '));
      expect(a.coins.length).toBe(coins); expect(worst).toBeLessThanOrEqual(6.1); expect(rate).toBeGreaterThan(coins > 100 ? 0.05 : 0.25);
      if (pads === 99) expect(exits).toBeGreaterThan(0);
      if (coins === 40) expect(Math.min(...hits)).toBeGreaterThan(0);
    });
});
it('une pièce immobile réapparaît', () => {
  let r = 0; const a = new Arena(0, { hit() {}, respawn: () => { r++; } });
  a.setPads(SHAPES[0].slots.map(() => false)); a.add(0);
  for (let f = 0; f < 60 * 8; f++) a.step(1 / 60);
  expect(r).toBeGreaterThan(0);
});
