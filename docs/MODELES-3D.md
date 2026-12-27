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
| Lanterne solaire « Fanous » (socle de marbre, colonne cannelée, lanterne hexagonale aux vitres éclairées, dôme doré, deux feuilles solaires) | `build_lantern.py` | 40 lanternes sur le terre-plein du boulevard, carrefours des 4 avenues dégagés ; le joueur ne les traverse pas | 730 sommets |
| Poste de travail : bureau (plateau arrondi, pieds traîneau en acier, voile de fond, goulotte) et fauteuil (piètement 5 branches à roulettes, assise et dossier galbés, accoudoirs) | `build_workstation.py` | Tous les postes des pavillons et le bureau du CEO ; l'écran vivant, le clavier et les objets restent ceux du composant | 6 objets par poste au lieu d'environ 21 |
| Tramway solaire à lévitation (coque profilée à deux nez, bandeau vitré sombre, filet doré, toit solaire, patin magnétique lumineux) | `build_tram.py` | Le tram qui fait le tour du boulevard, à la place de la boîte de marbre et de sa dalle solaire | 7 798 sommets |
| Abra solaire du lagon (coque galbée à étrave relevée, pont et bancs en cèdre, plat-bord doré, petite cabine vitrée, auvent solaire courbe sur 4 mâts dorés) | `build_boat.py` + `replace_in_glb.py` | Les bateaux du lagon, à la place de la coque à facettes et de son toit plat | 1 360 sommets (avant : 161) |
| Mêmes lanternes, réduites (0,62), sur les parapets des 4 ponts | `strip_materials.py` retire les anciennes lampes (bâton + boîte) de `gate_and_bridge.glb` | 40 lanternes, 10 par pont, aux places des anciennes lampes | 560 faces retirées du pont |

Formes provisoires retirées de la scène par le poste de travail : 557 boîtes et cylindres (anneau 2 : boîtes 504 → 317,
cylindres 289 → 119). Avec les postes et le tram, la mesure reste au même niveau (1 351 à 1 381 appels sur 3 passages).

Fluidité, mesurée sur la vue de départ (`node scripts/perf-scan.mjs`, 3 passages chacun, la mesure varie d'environ
±100 d'un passage à l'autre) : environ 1 420 appels de dessin, contre environ 1 405 sur master, donc au même niveau.
Triangles : 2,06 M contre 1,76 M. Pour y arriver :
- les 80 lanternes sont dessinées par instanciation : une seule commande de dessin par matière pour toutes ;
- leurs vitres sont opaques (éclairées) plutôt que transparentes ;
- la carrosserie garde les six matières de l'ancienne voiture : les voitures bougent, elles ne sont jamais fusionnées,
  donc chaque matière en plus coûterait une commande par voiture.

![Avant](modeles-3d/supercar-avant.jpg)
![Supercar Blender](modeles-3d/supercar-blender.jpg)
![Supercar en jeu](modeles-3d/supercar-en-jeu.jpg)
![Lanterne Blender](modeles-3d/lanterne-blender.jpg)
![Lanternes en jeu](modeles-3d/lanternes-en-jeu.jpg)
![Lanternes la nuit](modeles-3d/lanternes-nuit.jpg)
![Pont avant](modeles-3d/pont-avant.jpg)
![Pont après](modeles-3d/pont-apres.jpg)
![Pont sud après](modeles-3d/pont-sud-apres.jpg)
![Poste Blender](modeles-3d/poste-blender.jpg)
![Pavillon avant](modeles-3d/pavillon-avant.jpg)
![Pavillon après](modeles-3d/pavillon-apres.jpg)

Au passage, deux textes inventés par la version Gemini ont été remplacés : la 2ᵉ ligne de Mission Control
(« 578 HOLONS · BRIDGE 11ms · SOC2 ») affiche les vrais chiffres de l'orchestrateur, ou « aucun agent branché (simulé) » ;
et le panneau d'un poste en mode simulé ne prétend plus avoir « exécuté » les directives (« [200 OK] »).

![Tram avant](modeles-3d/tram-avant.jpg)
![Tram Blender](modeles-3d/tram-blender.jpg)
![Tram après](modeles-3d/tram-apres.jpg)

![Bateau avant](modeles-3d/bateau-avant.jpg)
![Bateau Blender](modeles-3d/bateau-blender.jpg)
![Bateau après](modeles-3d/bateau-apres.jpg)
![Bateau après, de profil](modeles-3d/bateau-apres-profil.jpg)

![Mission Control avant](modeles-3d/mission-control-avant.jpg)
![Mission Control après](modeles-3d/mission-control-apres.jpg)

## Régénérer

Avec Blender 4.2 installé :

```bash
blender -b -P scripts/blender/build_supercar.py -- /tmp/supercar.glb
blender -b -P scripts/blender/replace_in_glb.py -- public/models/vehicles_and_flora.glb /tmp/supercar.glb Supercar Wheel_FL Wheel_FR Wheel_RL Wheel_RR
blender -b -P scripts/blender/build_lantern.py -- public/models/solar_lantern.glb
blender -b -P scripts/blender/build_workstation.py -- public/models/workstation.glb
blender -b -P scripts/blender/build_tram.py -- public/models/solar_tram.glb
blender -b -P scripts/blender/build_boat.py -- /tmp/boat.glb
blender -b -P scripts/blender/replace_in_glb.py -- public/models/vehicles_and_flora.glb /tmp/boat.glb Boat
blender -b -P scripts/blender/strip_materials.py -- public/models/gate_and_bridge.glb CardinalBridge DarkMetal HeadlightGlow
blender -b -P scripts/blender/render_preview.py -- public/models/solar_lantern.glb /tmp/lanterne.png
```

Sans Blender, le module Python `bpy` (même version) fait la même chose :

```bash
python3.11 -m venv .bl && .bl/bin/pip install bpy==4.2.0
.bl/bin/python scripts/blender/build_lantern.py public/models/solar_lantern.glb
```

## Piège : les faces à une seule face

Blender affiche les deux côtés de chaque face ; le jeu (three.js) n'en dessine qu'un. Une face tournée vers
l'intérieur est invisible en jeu alors que le rendu Blender semble parfait (c'est arrivé à la coque du bateau). Le
rendu de contrôle a donc un mode qui montre ce que voit le jeu :

```bash
blender -b -P scripts/blender/render_preview.py -- modele.glb apercu.png --cull
```

## Prochains modèles (même méthode)

- les passants et les agents (aujourd'hui des boîtes articulées) : un personnage avec squelette, à partir de la
  chaîne déjà présente dans `src/characters/b3Technician.ts` ;
- l'eVTOL de `vehicles_and_flora.glb` ;
- le gong et le salon de recrutement du dôme, encore en cylindres.
