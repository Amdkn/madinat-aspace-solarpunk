# Modèles 3D : chaîne Blender en mode script (sans Tripo)

Les modèles sont construits par des scripts Python exécutés par Blender sans interface. Tout est reproductible :
relancer un script redonne le même fichier GLB. Aucun service payant, aucune image de l'Art Bible copiée.

## ADR-002 — Les modèles du jeu sont générés par script Blender

**Contexte.** Les voitures et le mobilier urbain étaient faits de boîtes (la Supercar : 288 sommets). Tripo
demande un abonnement ; un modèle fait à la main dans Blender ne se rejoue pas.

**Décision.**
1. Chaque modèle est un script `scripts/blender/build_*.py` (Blender 4.2) qui écrit un GLB.
2. Les matières portent les noms de la bibliothèque du jeu (`getSolarpunkMaterialLibrary`,
   `src/world/ShadersAndMaterials.ts`) : `CarPaint`, `ArchGlass`, `SolarPV`, `AbbassidGold`… Le jeu remplace
   chaque matière glTF par la sienne à partir du nom ; le modèle reçoit donc les vraies matières sans code en plus.
3. Un modèle qui remplace un existant garde ses noms de nœuds et ses pivots (ex. `Supercar`, `Wheel_FL` à l'axe de la
   roue) : le code de conduite et de trafic ne change pas.
4. On vérifie chaque modèle deux fois : rendu Cycles de contrôle (`render_preview.py`), puis capture dans la Cité.

**Conséquences.** Les modèles se modifient en changeant des nombres dans un script. Blender n'est requis que pour
régénérer, pas pour jouer (les GLB sont versionnés dans `public/models/`).

## Ce qui est livré

| Modèle | Script | Où dans la Cité | Taille |
|---|---|---|---|
| Supercar solaire « Al-Mansur GT » (carrosserie lissée, verrière, toit solaire courbe, bandeaux lumineux, jantes turbine dorées) | `build_supercar.py` | Les 16 voitures : 14 du trafic de l'Anneau 3, la voiture garée au sud et le rover | 2 880 sommets (avant : 288) |
| Lanterne solaire « Fanous » (socle de marbre, colonne cannelée, lanterne hexagonale éclairée, dôme doré, deux feuilles solaires) | `build_lantern.py` | 40 lanternes sur le terre-plein du boulevard, carrefours des 4 avenues dégagés ; le joueur ne les traverse pas | 778 sommets |

Mesure sur la vue de départ (`node scripts/perf-scan.mjs`) : 1 553 appels de dessin contre 1 614 sur master, soit 61
de moins. Triangles : 2,06 M contre 1,71 M.

![Avant](modeles-3d/supercar-avant.jpg)
![Supercar Blender](modeles-3d/supercar-blender.jpg)
![Supercar en jeu](modeles-3d/supercar-en-jeu.jpg)
![Lanterne Blender](modeles-3d/lanterne-blender.jpg)
![Lanternes en jeu](modeles-3d/lanternes-en-jeu.jpg)
![Lanternes la nuit](modeles-3d/lanternes-nuit.jpg)

## Régénérer

Avec Blender 4.2 installé :

```bash
blender -b -P scripts/blender/build_supercar.py -- /tmp/supercar.glb
blender -b -P scripts/blender/replace_in_glb.py -- public/models/vehicles_and_flora.glb /tmp/supercar.glb Supercar Wheel_FL Wheel_FR Wheel_RL Wheel_RR
blender -b -P scripts/blender/build_lantern.py -- public/models/solar_lantern.glb
blender -b -P scripts/blender/render_preview.py -- public/models/solar_lantern.glb /tmp/lanterne.png
```

Sans Blender, le module Python `bpy` (même version) fait la même chose :

```bash
python3.11 -m venv .bl && .bl/bin/pip install bpy==4.2.0
.bl/bin/python scripts/blender/build_lantern.py public/models/solar_lantern.glb
```

## Prochains modèles (même méthode)

- les passants et les agents (aujourd'hui des boîtes articulées) : un personnage avec squelette, à partir de la
  chaîne déjà présente dans `src/characters/b3Technician.ts` ;
- les lampadaires des ponts, qui font partie de `gate_and_bridge.glb` : à remplacer dans ce fichier avec
  `replace_in_glb.py`, une fois leurs nœuds séparés ;
- l'eVTOL et le bateau de `vehicles_and_flora.glb`.
