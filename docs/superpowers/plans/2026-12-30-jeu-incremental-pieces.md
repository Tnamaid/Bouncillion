# Jeu incrémental de pièces : plan de construction

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Un jeu web où des pièces rebondissent sur des trampolines, avec cinq maps qui se multiplient entre elles et un arbre de 30 nœuds.

**Architecture:** `core/` (règles pures, testables sans écran), `physics/` (Matter.js, sans rendu), `ui/` (canvas et DOM). L'économie ne connaît pas la physique : elle reçoit des « rebonds » et rend des gains.

**Tech Stack:** TypeScript, Vite, Vitest, Matter.js, break_infinity.js.

**Spec:** `docs/superpowers/specs/2026-12-30-jeu-incremental-pieces-design.md`

## Global Constraints
- Interface en français, téléphone en vertical, jouable à 360 px de large.
- 40 pièces au maximum au départ. Pièce coincée : 1,5 s immobile ou 6 s sans trampoline.
- Bonus de map : +2 % par niveau, ×2 tous les 25 niveaux, vers les autres maps seulement.
- Map quittée : 50 % du rendement. Hors ligne : 8 h au départ. Sauvegarde toutes les 10 s.
- Le prestige est toujours confirmé par le joueur, jamais automatique.

## Review Focus
1. Sauvegarde absente, abîmée ou stockage refusé : le jeu démarre quand même (tâche 3).
2. Nombres au-delà de 1e308 : ni `Infinity` ni `NaN` (tâche 1).
3. Horloge du téléphone reculée : aucun gain négatif (tâche 3).
4. Plafond de pièces atteint sans paire à fusionner : pas de blocage (tâche 2).
5. Onglet en arrière-plan : au retour, gains calculés d'un coup, sans rafale de physique (tâche 5).

## Tâches
- [x] **1. Nombres** `core/num.ts` : `fmt(n: Decimal): string`. Tests : 999 → « 999 », 1234 → « 1,23 K », 1e15 → « 1 aa », 1e18 → « 1 ab », 1e400 fini.
- [x] **2. Économie** `core/content.ts`, `core/economy.ts` : coûts, achats, fusion, bonus croisés, déblocage, arbre, prestige. Tests pour chaque règle, dont « le bonus d'une map ne s'applique pas à elle-même ».
- [x] **3. Sauvegarde** `core/save.ts` : `serialize`, `deserialize`, `offline`. Tests : aller-retour, données abîmées, horloge reculée, plafond de 8 h.
- [x] **4. Physique** `physics/arena.ts` : contenants, trampolines, rebonds, réapparition. Tests sur chaque map, 60 s simulées : des rebonds réguliers, aucune pièce perdue.
- [x] **5. Écran** `ui/*`, `main.ts` : rendu, boutons, panneaux Maps/Arbre/Prestige/Réglages, sons, effets.
- [x] **6. Rythme** `sim/pace.ts` : un joueur simulé mesure les temps de déblocage. Réglage des valeurs vers les cibles de la conception.
- [x] **7. Vérification** : parties dans un vrai navigateur, taille téléphone et ordinateur, puis publication privée.
