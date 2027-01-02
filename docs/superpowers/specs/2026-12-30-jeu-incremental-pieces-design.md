# Jeu incrémental de pièces qui rebondissent : conception

Statut : validé, construit en TypeScript. Nom : Bouncillion. Les choix marqués « (proposition) » viennent de Claude et n'ont pas été demandés explicitement.

## Intention

Un petit jeu incrémental avec arbre de compétences, sur la base de Coin Bounce!. Ce qui y plaît : la physique, les rebonds bien visibles, les pièces coincées qui réapparaissent, les maps aux formes variées. Ce qui y lasse : les niveaux passent trop vite, surtout à la fin, quand les améliorations deviennent intéressantes. Ici, le vrai but est de **faire de très grosses valeurs**.

## Objectifs

- Une progression longue, où l'on profite de ses améliorations une fois qu'elles sont puissantes.
- Des nombres qui montent sans plafond et dont la montée se ressent.
- Une physique lisible et agréable.
- Des maps qui restent utiles après en avoir débloqué d'autres.

## Hors périmètre (proposition)

- Publicité, achats réels, compte en ligne, classement, événements saisonniers.
- Publication sur l'App Store dans cette première version.
- Reprise du nom, des visuels ou des sons de Coin Bounce!.

## Ce qui serait un échec

- Une map qui se termine d'elle-même ou oblige à partir.
- Des rebonds confus, ou des pièces bloquées qui ne rapportent plus rien.
- De gros nombres qui ne changent rien à ce qu'on voit ou à ce qu'on décide.

## Approches envisagées

1. **Maps l'une après l'autre** : simple, mais on abandonne vite ce qu'on a construit.
2. **Maps toutes en parallèle** : multiplicateurs croisés, mais équilibrage plus délicat.
3. **Une seule map qui se transforme** : très continu, mais sans découverte de nouvelles maps.

**Retenu : un mélange de 1 et 2.** Dans chaque map, on ajoute ses trampolines au fur et à mesure sur la surface du contenant. Avancer dans une map augmente les gains des autres.

## Le jeu

### Dans une map

- Les pièces tombent dans un contenant et rebondissent. Chaque contact avec un trampoline rapporte de l'argent.
- La map démarre avec un seul trampoline. Les suivants s'achètent un à un et s'installent sur des emplacements prévus de la surface, visibles en pointillés. (proposition : 6 à 10 emplacements par map)
- Achats : **ajouter une pièce**, **fusionner** deux pièces identiques en une pièce du rang supérieur, **ajouter un trampoline**, **améliorer** un trampoline.
- Toucher un trampoline donne une impulsion aux pièces proches. (proposition)
- Gain d'un rebond = valeur de la pièce × puissance du trampoline × bonus de l'arbre × bonus des autres maps × critique éventuel.
- 40 pièces au maximum à l'écran. Au-delà, il faut fusionner. (proposition)

### Pièces coincées

Une pièce presque immobile pendant 1,5 s, ou qui n'a touché aucun trampoline depuis 6 s, disparaît et réapparaît en haut avec un court effet. Une pièce sortie du contenant réapparaît aussitôt. (seuils : proposition)

### Entre les maps

- Les maps se débloquent dans l'ordre, avec de l'argent. L'argent est commun à toutes.
- On circule librement entre les maps débloquées. Aucune ne se termine.
- Le **niveau d'une map** est la somme des niveaux de ses trampolines. Il donne un bonus à toutes les *autres* maps : +2 % par niveau, et ×2 tous les 25 niveaux. Les bonus des différentes maps se multiplient entre eux. (valeurs : proposition)
- Le bonus dépend du niveau, jamais des revenus, pour éviter une boucle qui s'emballe toute seule.
- Une map quittée continue de produire, à 50 % de son rendement moyen mesuré. L'arbre peut augmenter ce taux. (proposition)

### Les cinq maps de départ (proposition)

| Map | Forme | Spécialité |
|---|---|---|
| Le Bol | arrondi, large | aucune, on apprend le jeu |
| L'Entonnoir | parois inclinées | combo : rebonds rapprochés = gain croissant |
| Le Sablier | deux chambres | critique au passage du goulot |
| L'Escalier | paliers décalés | chaque trampoline différent touché augmente le gain |
| La Couronne | anneau avec un obstacle central | pièces rares plus fréquentes |

### Prestige et arbre de compétences (proposition)

- Le prestige est **toujours facultatif**. Il remet à zéro l'argent, les pièces et les trampolines, et donne des jetons permanents selon le total gagné depuis la dernière. Attendre rapporte davantage. Le gain de jetons est affiché avant de confirmer.
- Les maps débloquées et l'arbre sont conservés.
- L'arbre est commun à toutes les maps, avec environ 30 nœuds en trois branches :
  - **Physique** : rebonds plus vifs, trampolines plus larges, impulsion plus forte.
  - **Fortune** : critiques, pièces rares, combos.
  - **Automatisation** : achats et fusions automatiques, production des maps quittées, gains hors ligne.
- Chaque branche a deux gros nœuds qui changent la façon de jouer. Exemple : une pièce se dédouble brièvement sur un critique.
- Chaque branche finit par un nœud améliorable sans limite, pour que la progression n'ait pas de fin.

### Les grosses valeurs

- Affichage : K, M, B, T, puis aa, ab, ac… avec trois chiffres significatifs.
- Le moteur de nombres doit dépasser la limite habituelle de JavaScript (environ 1e308).
- Un gain nettement supérieur aux précédents a un effet plus fort : texte plus grand, éclat, légère secousse. Un réglage permet de réduire les effets.
- Chaque nouveau palier de suffixe est célébré, et le record est conservé.

### Écran

```
┌──────────────────────┐
│  12,4 ab    +3,1 aa/s│
│ ‹   L'Entonnoir    › │
│  bonus reçu : ×48    │
│                      │
│   \   o     o    /   │
│    \    +8 aa   /    │
│     \ ▬▬   o   /     │
│      \    ▬▬  /      │
│       \_┄┄___/       │
│                      │
│ Pièce Fusion Trampol.│
│  Maps  Arbre  Prestige│
└──────────────────────┘
```

On touche un trampoline posé pour voir son bouton d'amélioration.

### Sauvegarde

Automatique, sur l'appareil, toutes les 10 s et en quittant. Au retour, les gains hors ligne sont affichés, limités à 8 h au départ. Export et import de la sauvegarde sous forme de texte. (proposition)

## Technique (choix de Claude)

- Jeu web en TypeScript, pour téléphone en vertical, également jouable sur ordinateur. Construit avec Vite, dessiné sur un canvas.
- Physique : Matter.js, avec un pas de temps fixe. Visée : 60 images/s avec 40 pièces sur un téléphone récent.
- Seule la map affichée est simulée. Les autres utilisent leur rendement moyen.
- Trois parties séparées : règles et économie, physique, affichage. L'économie se teste sans écran.
- Un simulateur de partie vérifie le rythme.

## Rythme visé (proposition)

- Premier achat en moins de 15 s, deuxième map vers 10 min, premier prestige intéressant vers 45 min.
- Cinquième map après plusieurs heures de jeu.
- Après chaque déblocage, il reste toujours une amélioration atteignable en quelques minutes.

## Laissé au constructeur

Coûts exacts, liste détaillée des nœuds, tracé précis des contenants, sons.

## Changements après les premiers essais

Ces points remplacent ce qui est dit plus haut.

- Aucun maximum de pièces : le prix d'une pièce s'envole à mesure que le contenant se remplit. Fusionner fait baisser ce prix.
- Les niveaux des pièces se suivent : 3 d'écart au plus entre la meilleure et la plus faible. Les pièces en retard remontent toutes seules.
- Les trampolines peuvent couvrir toute la paroi, du fond jusqu'aux bords. Les pièces peuvent passer par-dessus bord ; une fois tombées, elles réapparaissent par le haut.
- On touche un trampoline pour le choisir, puis on l'améliore.
- Début ralenti : niveaux plus chers, mais plus puissants. Un trampoline double sa puissance tous les 5 niveaux.

## Équilibrage 2, d'après une vraie partie suivie

Constat : les 5 maps en 17 min 30, puis un prestige qui payait plus de deux fois tout l'arbre. Chaque nouvelle map était quasi gratuite et multipliait toutes les autres.

- Bonus d'une map aux autres : +2 % par niveau, ×2 tous les 100 niveaux (au lieu de 25).
- Prix et gains des maps 2 à 5 refaits : les premiers achats d'une nouvelle map se remboursent en une vingtaine de secondes.
- Jetons de prestige selon le nombre de chiffres gagnés : une dizaine au premier prestige utile.
- Le joueur simulé (`sim/pace.ts`) copie la façon de jouer observée. Il donne : maps vers 11 min, 40 min, 1 h 35 et 3 h 40 ; premier prestige utile vers 50 min.
- À surveiller : la progression ralentit nettement après 5 h.
