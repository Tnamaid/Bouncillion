/** Toutes les valeurs d'équilibrage sont ici. */
/** À augmenter à chaque changement d'équilibrage : le suivi de partie le note. */
export const BALANCE = 2;
export const TUNE = {
  crowd: 60,               // au-delà, le contenant se remplit et chaque pièce coûte vite plus cher
  autoMergeAt: 60,
  coinValueGrowth: 2.5,    // une fusion : 2 pièces → 1 pièce qui vaut 2,5×
  coinCost: 12, coinCostGrowth: 1.25, coinCostAccel: 1.005, coinsPerRank: 12,
  coinGap: 3,              // écart maximal entre la meilleure pièce et la plus faible
  mergeCostShare: 2,
  upCost: 15, upGrowth: 1.45, upAccel: 1.015, slotPower: 2.2, slotUp: 4, slotScale: 4,
  powerStep: 5,            // un trampoline double sa puissance tous les 5 niveaux
  milestone: 100,          // bonus aux autres maps : ×2 tous les 100 niveaux
  bonusPerLevel: 0.02,
  leftRate: 0.5,
  offlineHours: 8,
  hitsPerCoin: 0.6,        // rendement supposé avant toute mesure
  tokenFrom: 9, tokenMul: 0.6, tokenPow: 1.7, // jetons = mul × (chiffres gagnés au-delà de 10^9)^pow
  startBoost: 30,
};

export interface MapDef {
  id: string; name: string; perk: string;
  unlock: string; cost: number; value: number;
  slotCosts: number[];
}
/** Prix des trampolines, du fond vers les bords. */
const SLOTS = [0, 40, 400, 5e3, 8e4, 2e6, 8e7, 4e9, 3e11, 3e13, 4e15, 6e17, 1e20];
export const MAPS: MapDef[] = [
  { id: 'bol', name: 'Le Bol', perk: 'La map de départ, sans règle spéciale.', unlock: '0', cost: 1, value: 1,
    slotCosts: SLOTS.slice(0, 11) },
  { id: 'entonnoir', name: "L'Entonnoir", perk: "Combo : les rebonds rapprochés rapportent jusqu'à 3 fois plus.", unlock: '6e6', cost: 600, value: 70,
    slotCosts: SLOTS.slice(0, 11) },
  { id: 'sablier', name: 'Le Sablier', perk: 'Une pièce qui passe le goulot fait un critique assuré.', unlock: '4e10', cost: 4e6, value: 3e4,
    slotCosts: SLOTS.slice(0, 11) },
  { id: 'escalier', name: "L'Escalier", perk: "Chaque trampoline différent touché d'affilée augmente le gain.", unlock: '6e15', cost: 5e11, value: 1e7,
    slotCosts: SLOTS.slice(0, 13) },
  { id: 'couronne', name: 'La Couronne', perk: 'Les pièces rares y sont 5 fois plus fréquentes.', unlock: '5e26', cost: 4e22, value: 1e13,
    slotCosts: SLOTS.slice(0, 13) },
];

export type Branch = 'physique' | 'fortune' | 'auto';
export interface Node {
  id: string; branch: Branch; name: string; text: string;
  max: number; cost: number; growth: number;
  req: string[]; col: number; row: number; big?: boolean;
}
const n = (branch: Branch, id: string, name: string, text: string, max: number, cost: number, growth: number,
  req: string[], col: number, row: number, big = false): Node => ({ branch, id, name, text, max, cost, growth, req, col, row, big });

export const TREE: Node[] = [
  n('physique', 'p1', 'Métal lourd', 'Tous les gains +25 % par niveau, cumulés.', 10, 1, 1.7, [], 1, 0),
  n('physique', 'p2', 'Rebond vif', 'Le jeu bouge 8 % plus vite par niveau.', 5, 3, 2.6, ['p1'], 0, 1),
  n('physique', 'p3', 'Grand saut', 'Une pièce qui sort du contenant rapporte 3 rebonds de plus par niveau.', 5, 3, 2.4, ['p1'], 2, 1),
  n('physique', 'p4', 'Main lourde', "Une pièce que tu relances paie +60 % par niveau à son prochain rebond.", 5, 5, 2.5, ['p2'], 0, 2),
  n('physique', 'p5', 'Parois payantes', "Toucher une paroi rapporte 4 % d'un rebond par niveau.", 5, 8, 2.8, ['p2', 'p3'], 1, 2),
  n('physique', 'p6', 'Bon artisan', 'Améliorer un trampoline coûte 8 % de moins par niveau.', 8, 5, 2.3, ['p3'], 2, 2),
  n('physique', 'p7', 'Choc en chaîne', "Deux pièces qui se cognent rapportent 25 % d'un rebond.", 1, 60, 1, ['p4'], 0, 3, true),
  n('physique', 'p8', 'Surtension', 'Tous les 40 rebonds, un trampoline paie 10 fois plus pendant 5 s.', 1, 90, 1, ['p6'], 2, 3, true),
  n('physique', 'p9', 'Frappe en série', 'Ajouter une pièce coûte 15 % de moins par niveau.', 5, 40, 3, ['p5'], 1, 3),
  n('physique', 'p10', 'Masse infinie', 'Tous les gains ×2 par niveau. Sans limite.', Infinity, 150, 3.2, ['p7', 'p8', 'p9'], 1, 4),

  n('fortune', 'f1', 'Coup de chance', 'Chance de critique +2 % par niveau.', 10, 1, 1.7, [], 1, 0),
  n('fortune', 'f2', 'Gros coup', 'Un critique paie 5 fois de plus par niveau.', 10, 3, 2, ['f1'], 0, 1),
  n('fortune', 'f3', 'Bon filon', 'Pièces rares 50 % plus fréquentes par niveau.', 5, 3, 2.4, ['f1'], 2, 1),
  n('fortune', 'f4', 'Critique au carré', "10 % de chance par niveau qu'un critique compte deux fois.", 3, 12, 4, ['f2'], 0, 2),
  n('fortune', 'f5', 'Sens du rythme', "Dans toutes les maps, le combo peut monter de 0,5 en plus par niveau.", 6, 6, 2.4, ['f2', 'f3'], 1, 2),
  n('fortune', 'f6', 'Or pur', 'Une pièce rare paie 10 fois de plus par niveau.', 5, 8, 2.6, ['f3'], 2, 2),
  n('fortune', 'f7', 'Dédoublement', 'Sur un critique, la pièce se dédouble pendant 4 s.', 1, 60, 1, ['f4'], 0, 3, true),
  n('fortune', 'f8', 'Pluie dorée', 'Toutes les 60 s, toutes les pièces deviennent rares pendant 6 s.', 1, 90, 1, ['f6'], 2, 3, true),
  n('fortune', 'f9', 'Collection', 'Le prestige donne 15 % de jetons en plus par niveau.', 5, 30, 2.8, ['f5'], 1, 3),
  n('fortune', 'f10', 'Veine infinie', 'Tous les gains ×2 par niveau. Sans limite.', Infinity, 150, 3.2, ['f7', 'f8', 'f9'], 1, 4),

  n('auto', 'a1', 'Pièces en série', 'Ajoute des pièces automatiquement.', 1, 2, 1, [], 1, 0),
  n('auto', 'a2', 'Fonderie', 'Fusionne les pièces automatiquement.', 1, 4, 1, ['a1'], 0, 1),
  n('auto', 'a3', 'Atelier', 'Améliore les trampolines automatiquement.', 1, 6, 1, ['a1'], 2, 1),
  n('auto', 'a4', 'Bonnes maps', 'Les maps que tu quittes produisent 10 % de plus par niveau.', 5, 5, 2.4, ['a2'], 0, 2),
  n('auto', 'a5', 'Installateur', 'Pose les nouveaux trampolines automatiquement.', 1, 12, 1, ['a2', 'a3'], 1, 2),
  n('auto', 'a6', 'Nuit longue', 'Gains hors ligne pendant 4 h de plus par niveau.', 4, 6, 2.2, ['a3'], 2, 2),
  n('auto', 'a7', "Chef d'orchestre", "L'automatisation travaille dans toutes les maps à la fois.", 1, 50, 1, ['a4'], 0, 3, true),
  n('auto', 'a8', 'Héritage', 'Après un prestige, garde 20 % des niveaux de tes trampolines.', 1, 90, 1, ['a6'], 2, 3, true),
  n('auto', 'a9', 'Coup de pouce', 'Commence après chaque prestige avec 30 fois plus d\'argent par niveau.', 5, 20, 2.6, ['a5'], 1, 3),
  n('auto', 'a10', 'Réseau infini', 'Tous les gains ×2 par niveau. Sans limite.', Infinity, 150, 3.2, ['a7', 'a8', 'a9'], 1, 4),
];
export const NODE: Record<string, Node> = Object.fromEntries(TREE.map(x => [x.id, x]));
