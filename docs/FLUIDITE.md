# Chantier fluidité (v1) — dessiner seulement ce qui compte, sans changer l'apparence

> 2026-12-14. Composant `src/world/StaticOptimizer.tsx`, monté dans le Canvas principal. `?noopt` le désactive
> (comparaison A/B) ; `?perf` affiche images/s, temps de trame, appels de dessin, triangles.

## Mesure (même vue de départ, build servi, `npm run build && node scripts/perf-scan.mjs`)

| | Appels de dessin / image | Triangles |
| --- | --- | --- |
| Avant (`?noopt`) | **5 206** | 2,07 M |
| Après | **1 352 (−74 %)** | 1,79 M |

Captures A/B à la même seconde : identiques à l'œil. Mesure CPU sans GPU : seul le nombre d'appels est comparable ;
les images/s se mesurent sur ta machine avec `?perf`.

## Ce que fait l'optimiseur

1. **Attend que la cité ait fini de charger** (nombre d'objets stable 4 s), puis photographie la scène.
2. **Regroupe les objets immobiles** par apparence de matériau (1 218 matériaux → 177 apparences réelles ; la couleur
   passe dans les sommets), **par case de 50 m** : une case hors du champ de la caméra n'est pas dessinée du tout.
3. **Regroupe les pièces fixes d'un ensemble mobile** dans le repère de leur plus haut parent rigide (le groupe suit
   l'animation).
4. **Masque à l'écran et aux ombres** les petits objets animés qui feraient moins de ~1,5 px (réapparition avec
   hystérésis), à la manière des grands mondes ouverts qui ne traitent que la partie visible.
5. **Ne détruit rien** : les originaux restent dans l'arbre React, invisibles mais toujours touchés par les rayons
   (caméra, collisions) ; les objets portant un clic ou un survol ne sont jamais regroupés ; un chien de garde rend
   les originaux dès qu'un membre bouge, change d'aspect ou est masqué par un parent.

## Suite

Intégrer les modèles 3D de jeu (kits Tripo segmentés, personnages riggés) une fois la fluidité validée sur ta
machine : ils passeront par le même optimiseur.
