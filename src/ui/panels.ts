import { D, fmt, fmtTime } from '../core/num';
import { MAPS, NODE, TREE, type Branch } from '../core/content';
import * as E from '../core/economy';
import { deserialize, offlineCap, serialize } from '../core/save';
import type { Play } from '../play';
import { thumb } from './draw';
import { lg } from '../core/journal';
import { chord, click } from './sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const TITLES: Record<string, string> = { maps: 'Maps', tree: 'Arbre', melt: 'Prestige', opts: 'Réglages' };
const BR: [Branch, string][] = [['physique', 'Physique'], ['fortune', 'Fortune'], ['auto', 'Automatisation']];
export interface Hooks { play(): Play; go(map: number): void; load(s: E.State): void; save(): void; toast(t: string): void; note(k: string, x?: Record<string, unknown>): void; track(on: boolean): void; journal(): { count: number; state: string; text: string } }

export function panels(h: Hooks) {
  let open: string | null = null, branch: Branch = 'physique', sel = 'p1', armed = '', thumbs = '';
  const st = () => h.play().s;
  const set = (el: Element | null, t: string) => { if (el && el.textContent !== t) el.textContent = t; };

  // Maps
  $('p-maps').innerHTML = MAPS.map((m, i) => `<div class="map" data-i="${i}"><canvas></canvas><div><h3>${m.name}</h3><p class="perk">${m.perk}</p><p class="gold"></p></div><button class="btn"></button></div>`).join('');
  const rows = [...document.querySelectorAll<HTMLElement>('.map')];
  rows.forEach((r, i) => r.querySelector('button')!.addEventListener('click', () => {
    const s = st();
    if (!s.maps[i].unlocked) { if (!E.unlockMap(s, i)) return; h.note('unlock', { m: i }); chord(4); h.toast(`${MAPS[i].name} est à toi !`); }
    h.go(i); h.save(); if (innerWidth < 900) show(null); update();
  }));
  // Arbre
  $('p-tree').innerHTML = `<div class="branches">${BR.map(([b, n]) => `<button data-b="${b}">${n}</button>`).join('')}</div><div id="tree"></div><div id="detail"><h3></h3><p></p><button class="btn"></button></div>`;
  const tree = $('tree');
  const build = () => {
    const list = TREE.filter(x => x.branch === branch), X = (c: number) => `${(c * 2 + 1) * 100 / 6}%`, Y = (r: number) => r * 92 + 46;
    tree.innerHTML = `<svg aria-hidden="true">${list.flatMap(x => x.req.map(q => `<line data-q="${q}" data-t="${x.id}" x1="${X(NODE[q].col)}" y1="${Y(NODE[q].row)}" x2="${X(x.col)}" y2="${Y(x.row)}"/>`)).join('')}</svg>` +
      list.map(x => `<button class="node${x.big ? ' big' : ''}" data-n="${x.id}" style="grid-column:${x.col + 1};grid-row:${x.row + 1}">${x.name}<small></small></button>`).join('');
  };
  build();
  document.querySelectorAll<HTMLElement>('[data-b]').forEach(b => b.addEventListener('click', () => { branch = b.dataset.b as Branch; sel = TREE.find(x => x.branch === branch)!.id; build(); update(); }));
  tree.addEventListener('click', e => { const n = (e.target as Element).closest<HTMLElement>('[data-n]'); if (n) { sel = n.dataset.n!; update(); } });
  $('detail').querySelector('button')!.addEventListener('click', () => { if (E.buyNode(st(), sel)) { h.note('node', { id: sel, l: E.lv(st(), sel) }); chord(3); h.play().sync(); h.save(); update(); } });
  // Prestige
  $('p-melt').innerHTML = `<p>Échange tout ce que tu as gagné contre des jetons. Ils servent dans l'arbre et restent pour toujours. Rien ne t'oblige à le faire : plus tu attends, plus tu en reçois.</p><div><p class="huge"></p><p class="sub"></p></div><dl><div><dt>Remis à zéro</dt><dd>Argent, pièces et trampolines</dd></div><div><dt>Conservé</dt><dd>Maps débloquées, arbre, jetons</dd></div></dl><button class="btn"></button>`;
  $('p-melt').querySelector('button')!.addEventListener('click', () => {
    if (armed !== 'melt') { armed = 'melt'; update(); return; }
    armed = ''; const g = E.refonteGain(st()), sec = Math.round(st().runTime), had = st().tokens, run = st().run;
    if (E.refonte(st())) { h.note('prestige', { gain: lg(g), had: lg(had), run: lg(run), sec }); h.go(st().maps.filter(m => m.unlocked).length - 1); h.toast(`+${fmt(g)} jetons à dépenser dans l'arbre`); chord(5); h.save(); show('tree'); }
  });
  // Réglages
  const tog = (id: string, t: string) => `<button class="row" data-o="${id}"><span>${t}</span><em></em></button>`;
  $('p-opts').innerHTML = tog('sound', 'Sons') + tog('calm', 'Effets réduits') +
    `<h3>Automatisation</h3><p>À débloquer dans l'arbre. Elle dépense au plus un quart de ton argent à la fois.</p>` + tog('coin', 'Ajouter des pièces') + tog('merge', 'Fusionner') + tog('up', 'Améliorer les trampolines') + tog('slot', 'Poser les trampolines') +
    `<h3>Suivi de ta partie</h3><p>Note tes achats, tes attentes et ta progression pour régler l'équilibrage. C'est privé : toi seul, et Claude quand tu le lui demandes.</p>` + tog('track', 'Suivre ma partie') + `<p id="jstate"></p><button class="btn soft" id="jcopy">Copier le suivi</button>` +
    `<h3>Partie</h3><p id="stats"></p><p>Ta partie est gardée sur cet appareil. Pour la déplacer, copie ce texte et colle-le sur l'autre.</p><textarea id="saveText" aria-label="Texte de sauvegarde" spellcheck="false"></textarea><div class="two"><button class="btn soft" id="exp">Copier ma partie</button><button class="btn soft" id="imp">Charger ce texte</button></div><button class="btn red" id="wipe"></button>`;
  const AUTO: Record<string, string> = { coin: 'a1', merge: 'a2', up: 'a3', slot: 'a5' };
  document.querySelectorAll<HTMLElement>('[data-o]').forEach(b => b.addEventListener('click', () => {
    const s = st(), o = b.dataset.o!;
    if (o === 'sound') s.sound = !s.sound; else if (o === 'calm') s.calm = !s.calm; else if (o === 'track') { s.track = !s.track; h.track(s.track); } else s.auto[o as E.AutoKey] = !s.auto[o as E.AutoKey];
    h.save(); update();
  }));
  const area = $<HTMLTextAreaElement>('saveText');
  $('exp').addEventListener('click', async () => {
    area.value = btoa(serialize(st())); area.select();
    try { await navigator.clipboard.writeText(area.value); h.toast('Partie copiée'); } catch { h.toast('Sélectionne le texte et copie-le'); }
  });
  $('jcopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(h.journal().text); h.toast('Suivi copié'); } catch { h.toast('Copie refusée par le navigateur'); } });
  $('imp').addEventListener('click', () => {
    let s: E.State | null = null; try { s = deserialize(atob(area.value.trim())); } catch { /* texte invalide */ }
    if (!s) { h.toast("Ce texte n'est pas une partie valide"); return; }
    h.load(s); h.toast('Partie chargée'); update();
  });
  $('wipe').addEventListener('click', () => { if (armed !== 'wipe') { armed = 'wipe'; update(); return; } armed = ''; h.load(E.newState()); h.toast('Nouvelle partie'); update(); });

  function show(p: string | null) {
    if (p !== open) click();
    open = p; armed = ''; $('panel').hidden = !p;
    for (const k of Object.keys(TITLES)) $('p-' + k).hidden = k !== p;
    document.querySelectorAll<HTMLElement>('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === p));
    if (p) { set($('ptitle'), TITLES[p]); $('panel').scrollTop = 0; update(); }
  }
  document.querySelectorAll<HTMLElement>('[data-p]').forEach(b => b.addEventListener('click', () => show(open === b.dataset.p && innerWidth < 900 ? null : b.dataset.p!)));
  $('pclose').addEventListener('click', () => show(null));
  addEventListener('keydown', e => { if (e.key === 'Escape' && innerWidth < 900) show(null); });

  function update() {
    const s = st(), nm = E.nextMap(s), gain = E.refonteGain(s);
    document.querySelector('[data-p=maps]')!.classList.toggle('dot', nm > 0 && s.money.gte(MAPS[nm].unlock));
    document.querySelector('[data-p=tree]')!.classList.toggle('dot', E.anyNode(s));
    const own = `${fmt(s.tokens)} jeton${s.tokens.gte(2) ? 's' : ''}`;
    set($('ptok'), open === 'tree' ? own : open === 'melt' ? (gain.gte(1) ? `${own} (+${fmt(gain)})` : own) : '');
    if (open === 'maps') {
      const key = s.maps.map(m => m.unlocked + m.levels.map(l => +(l > 0)).join('')).join();
      if (key !== thumbs) { thumbs = key; rows.forEach((r, i) => thumb(r.querySelector('canvas')!, i, s.maps[i].levels, !s.maps[i].unlocked)); }
      rows.forEach((r, i) => {
        const m = s.maps[i], b = r.querySelector('button')!; r.classList.toggle('here', i === s.current);
        set(r.querySelector('.gold'), m.unlocked ? `Niveau ${E.mapLevel(m)} : gains des autres maps ×${fmt(E.givenBonus(E.mapLevel(m)))}` : '');
        set(b, i === s.current ? 'Tu y es' : m.unlocked ? 'Y aller' : i === nm ? `Débloquer : ${fmt(D(MAPS[i].unlock))}` : 'Débloque la précédente');
        b.disabled = i === s.current || (!m.unlocked && (i !== nm || s.money.lt(MAPS[i].unlock)));
      });
    } else if (open === 'tree') {
      document.querySelectorAll<HTMLElement>('[data-b]').forEach(b => b.classList.toggle('on', b.dataset.b === branch));
      tree.querySelectorAll<HTMLElement>('.node').forEach(n => {
        const id = n.dataset.n!, x = NODE[id], l = E.lv(s, id);
        n.classList.toggle('shut', !E.nodeOpen(s, id)); n.classList.toggle('can', E.nodeBuyable(s, id)); n.classList.toggle('full', l >= x.max); n.classList.toggle('sel', id === sel);
        set(n.querySelector('small'), l >= x.max ? 'Complet' : x.max === Infinity ? `niv. ${l}` : `${l} / ${x.max}`);
      });
      tree.querySelectorAll<SVGLineElement>('line').forEach(l => l.classList.toggle('on', E.lv(s, l.dataset.q!) > 0));
      const x = NODE[sel], d = $('detail'), b = d.querySelector('button')!, l = E.lv(s, sel);
      set(d.querySelector('h3'), x.name); set(d.querySelector('p'), x.text); b.disabled = !E.nodeBuyable(s, sel);
      set(b, l >= x.max ? 'Complet' : !E.nodeOpen(s, sel) ? `Débloque d'abord : ${x.req.map(r => NODE[r].name).join(' ou ')}` : `${l ? 'Améliorer' : 'Débloquer'} : ${fmt(E.nodeCost(s, sel))} jeton${E.nodeCost(s, sel).gte(2) ? 's' : ''}`);
    } else if (open === 'melt') {
      const p = $('p-melt'), b = p.querySelector('button')!, ok = gain.gte(1);
      set(p.querySelector('.huge'), `+${fmt(gain)}`);
      set(p.querySelector('.sub'), ok ? `jetons pour ${fmt(s.run)} gagnés en ${fmtTime(s.runTime)}` : `Possible à partir de ${fmt(E.refonteFrom(s))} gagnés. Tu en es à ${fmt(s.run)}.`);
      b.disabled = !ok; b.classList.toggle('red', armed === 'melt'); set(b, !ok ? 'Pas encore' : armed === 'melt' ? 'Oui, tout échanger' : 'Faire un prestige');
    } else if (open === 'opts') {
      document.querySelectorAll<HTMLButtonElement>('[data-o]').forEach(b => {
        const o = b.dataset.o!, lock = AUTO[o] && !E.lv(s, AUTO[o]), on = o === 'sound' ? s.sound : o === 'calm' ? s.calm : o === 'track' ? s.track : s.auto[o as E.AutoKey];
        b.disabled = !!lock; b.setAttribute('aria-pressed', String(!lock && on)); set(b.querySelector('em'), lock ? 'Dans l\'arbre' : on ? 'Oui' : 'Non');
      });
      const j = h.journal(); set($('jstate'), `${j.count} action${j.count > 1 ? 's' : ''} notée${j.count > 1 ? 's' : ''}. ${j.state === 'ok' ? 'Suivi envoyé automatiquement.' : j.state === 'attente' ? 'Connexion en cours.' : 'Gardé sur cet appareil : envoi impossible ici.'}`);
      set($('stats'), `Record : ${fmt(s.best)}. Temps de jeu : ${fmtTime(s.time)}. Prestiges : ${s.refontes}. Gains hors ligne : ${fmtTime(offlineCap(s))} au plus.`);
      set($('wipe'), armed === 'wipe' ? 'Oui, tout effacer' : 'Recommencer de zéro');
    }
  }
  return { show, update, isOpen: () => open };
}
