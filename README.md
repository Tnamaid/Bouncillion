# Bouncillion

Un jeu incrémental où des pièces rebondissent sur des trampolines, jusqu'à des valeurs énormes.

- Cinq maps aux formes différentes, dont les bonus se multiplient entre eux
- Des pièces à ajouter et à fusionner, des trampolines à poser un par un
- Un arbre de 30 compétences, alimenté par une refonte toujours facultative
- Gains hors ligne et sauvegarde automatique sur l'appareil

## Lancer le jeu

```bash
npm install
npm run dev
```

## Autres commandes

| Commande | Effet |
|---|---|
| `npm run build` | Construit le jeu en un seul fichier, `dist/index.html` |
| `npm test` | Lance les tests des règles et de la physique |
| `npm run pace` | Simule une partie pour mesurer le rythme |

## Organisation

- `src/core` : règles, économie, sauvegarde. Les valeurs d'équilibrage sont dans `content.ts`.
- `src/physics` : contenants et rebonds (Matter.js)
- `src/ui` : dessin, panneaux, sons
- `docs` : conception et plan
