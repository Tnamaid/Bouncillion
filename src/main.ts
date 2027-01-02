import './ui/style.css';
import { fmt, fmtAge, fmtTime, type D } from './core/num';
import { BALANCE, MAPS, TUNE } from './core/content';
import * as E from './core/economy';
import { deserialize, offline, serialize } from './core/save';
import { Play } from './play';
import { clearSprites, Renderer, THEME } from './ui/draw';
import { panels } from './ui/panels';
import { Journal, lg, type Buy } from './core/journal';
import { Sync } from './ui/sync';
import { chord, click, setSound, wake } from './ui/sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEY = 'bouncillion-save', JKEY = 'bouncillion-journal';
const read = (k = KEY) => { try { return localStorage.getItem(k); } catch { return null; } };
const hot = (window as any).claude?.hot;

function start(data: any): void {
  const a = deserialize(read()), b = deserialize(typeof data?.save === 'string' ? data.save : null);
  let s = (a && b ? (a.seen >= b.seen ? a : b) : a ?? b) ?? E.newState();
  let play!: Play, toastT = 0;
  const log = new Journal(read(JKEY));
  const saveLog = () => { try { localStorage.setItem(JKEY, log.text()); } catch { /* journal non gardé */ } };
  const save = () => { saveLog(); try { localStorage.setItem(KEY, serialize(s)); } catch { /* stockage indisponible : le jeu continue */ } };
  const toast = (t: string, ms = 2600) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = window.setTimeout(() => $('toast').classList.remove('on'), ms); };
  const paint = () => { const t = THEME[s.current]; document.documentElement.style.setProperty('--ground', t.bg); document.documentElement.style.setProperty('--deep', t.deep); };
  const go = (m: number) => { if (s.maps[m]?.unlocked) { if (m !== s.current) log.add(s, 'map', { from: s.current, to: m }); play.enter(m); paint(); hud(); } };
  const boot = (n: E.State) => { s = n; log.on = s.track; play = new Play(s); play.onTier = x => { toast(`Nouveau palier : ${x} !`); chord(5); play.burst(200, 250, '#ffc93c', 50); }; setSound(s.sound); paint(); };
  const away = () => { const r = offline(s, Date.now()); if (r.sec >= 60) log.add(s, 'away', { sec: Math.round(r.sec), gain: lg(r.gain) }); if (r.sec >= 60 && r.gain.gte(1)) toast(`${fmtTime(r.sec)} d'absence : +${fmt(r.gain)}`, 5000); };

  boot(s); log.add(s, 'open', { bal: BALANCE, w: innerWidth, h: innerHeight }); away();
  const sync = new Sync(() => log, saveLog);
  const cv = $<HTMLCanvasElement>('cv'), ren = new Renderer(cv);
  const ui = panels({ play: () => play, go, save, toast, load: n => { n.seen = Date.now(); log.restart(); boot(n); log.add(s, 'start', { bal: BALANCE, time: Math.round(s.time) }); save(); hud(); },
    note: (k, x) => { log.add(s, k, x); }, track: on => { log.on = on; }, journal: () => ({ count: log.d.count, state: sync.state, text: log.text() }) });

  // Achats : un appui, ou garder appuyé pour enchaîner.
  const picked = () => (play.sel >= 0 && s.maps[s.current].levels[play.sel] ? play.sel : -1);
  const acts: Record<string, () => boolean> = {
    coin: () => !!E.buyCoin(s, s.current), merge: () => !!E.merge(s, s.current),
    slot: () => E.buySlot(s, s.current) >= 0, cheap: () => E.upgrade(s, s.current, E.cheapest(s, s.current)),
    up: () => picked() >= 0 && E.upgrade(s, s.current, picked()),
  };
  const act = (k: string) => {
    const slot = k === 'up' ? picked() : k === 'cheap' ? E.cheapest(s, s.current) : k === 'slot' ? E.nextSlot(s.maps[s.current]) : -1;
    const done = $('b-' + k).classList.contains('ok') ? log.buying(s, k as Buy, slot) : () => {};
    const ok = acts[k](); if (ok) { done(); if (k !== 'up' && k !== 'cheap') play.sync(); click(); hud(); } return ok; };
  for (const k of Object.keys(acts)) {
    const b = $('b-' + k); let t = 0;
    const stop = () => clearTimeout(t);
    b.addEventListener('pointerdown', e => {
      if (e.button) return; stop(); act(k); let wait = 130;
      const rep = () => { act(k); wait = Math.max(35, wait * 0.93); t = window.setTimeout(rep, wait); };
      t = window.setTimeout(rep, 380);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stop);
    addEventListener('blur', stop);
    b.addEventListener('click', e => { if (e.detail === 0) act(k); });
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  cv.addEventListener('pointerdown', e => { const p = ren.toWorld(e.clientX, e.clientY); play.tap(p.x, p.y); if (play.sel >= 0) log.taps++; hud(); });
  $('unsel').addEventListener('click', () => { play.sel = -1; hud(); });
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  $('prev').addEventListener('click', () => go(s.current - 1)); $('next').addEventListener('click', () => go(s.current + 1));

  const set = (el: Element, t: string) => { if (el.textContent !== t) el.textContent = t; };
  const btn = (k: string, sub: string, cost: D | null) => {
    const b = $('b-' + k); set(b.children[1], sub); set(b.lastElementChild!, cost ? fmt(cost) : '');
    const ok = !!cost && s.money.gte(cost); b.classList.toggle('ok', ok); b.setAttribute('aria-disabled', String(!ok));
  };
  function hud(): void {
    const i = s.current, m = s.maps[i], k = picked(), n = E.nextSlot(m), pair = E.mergePair(m);
    set($('money'), fmt(s.money)); set($('rate'), `${fmt(play.rate())} par seconde`);
    set($('mapname'), MAPS[i].name);
    const bonus = E.receivedBonus(s, i); set($('mapbonus'), bonus.gt(1.05) ? `autres maps : ×${fmt(bonus)}` : 'aucun bonus reçu');
    $<HTMLButtonElement>('prev').disabled = i === 0; $<HTMLButtonElement>('next').disabled = !s.maps[i + 1]?.unlocked;
    set($('b-coin').children[0], `Pièce ${E.newCoinRank(m) + 1}`);
    btn('coin', `${m.coins.length} en jeu`, E.coinCost(s, i));
    btn('merge', pair ? `${m.coins[pair[0]] + 1}+${m.coins[pair[0]] + 1} → ${m.coins[pair[0]] + 2}` : 'pas de paire', pair ? E.mergeCost(s, i) : null);
    btn('slot', n < 0 ? 'tous posés' : `${n + 1}ᵉ sur ${m.levels.length}`, n < 0 ? null : E.slotCost(i, n));
    const c = E.cheapest(s, i), next2 = (l: number) => (Math.floor(l / TUNE.powerStep) + 1) * TUNE.powerStep;
    btn('cheap', `contour jaune, niv. ${m.levels[c]}`, E.upCost(s, i, c));
    $('uphint').hidden = k >= 0; $('chosen').hidden = k < 0;
    if (k >= 0) btn('up', `niv. ${m.levels[k]}, ×2 au ${next2(m.levels[k])}`, E.upCost(s, i, k));
    set($('st-coin'), `Niveau ${Math.max(...m.coins) + 1}`); set($('st-gain'), fmt(m.earned)); set($('st-time'), fmtAge((Date.now() - m.since) / 1000));
    setSound(s.sound);
    log.watch(s, Object.fromEntries(Object.keys(acts).map(x => [x, $('b-' + x).classList.contains('ok') && (x !== 'up' || k >= 0)])));
  }

  let last = performance.now(), hudIn = 0, saveIn = 10, sendIn = 30;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const dt = Math.max(0, (now - last) / 1000); last = now;
    // Retour d'arrière-plan : on compte l'absence d'un coup, sans rejouer la physique.
    if (dt > 2) { away(); return; }
    s.seen = Date.now(); play.tick(dt); log.tick(s, dt);
    ren.draw({ arena: play.arena, levels: play.map.levels, sel: play.sel, cheap: E.cheapest(s, s.current), next: E.nextSlot(play.map), can: play.map.levels.map((l, k) => l > 0 && s.money.gte(E.upCost(s, s.current, k))), over: play.over, pops: play.pops, sparks: play.sparks, shake: play.shake, rain: play.rainLeft > 0, calm: s.calm, time: s.time });
    if ((hudIn -= dt) <= 0) { hudIn = 0.12; hud(); ui.update(); }
    if ((saveIn -= dt) <= 0) { saveIn = 10; save(); }
    if ((sendIn -= dt) <= 0) { sendIn = 30; void sync.flush(); }
  }
  const ro = new ResizeObserver(() => ren.resize()); ro.observe(cv); ren.resize();
  document.fonts?.ready.then(clearSprites);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); void sync.flush(); } }); addEventListener('pagehide', save);
  hot?.snapshot?.(() => ({ save: serialize(s) }));
  if (matchMedia('(prefers-reduced-motion:reduce)').matches && !a && !b) s.calm = true;
  if (innerWidth >= 900) ui.show('maps');
  if (!a && !b) toast('Touche le trampoline pour relancer ta pièce', 7000);
  hud(); requestAnimationFrame(frame);
}
if (hot?.ready) hot.ready(start); else start(hot?.data);
