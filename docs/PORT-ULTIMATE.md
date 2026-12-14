# Apports de madinat-aspace-ultimate (plomberie, sans changement visible)

> 2026-12-14. Rien de la v1 n'est modifié ni retiré : ajouts seulement, plus 2 lignes dans `src/App.tsx` (la sonde
> `?perf`, inerte sans ce paramètre). Source : `Amdkn/madinat-aspace-ultimate`, ADR-005 à ADR-012.

| Apport | Où | À quoi ça sert |
| --- | --- | --- |
| **CI GitHub** | `.github/workflows/ci.yml` | À chaque PR et push sur `master` : tests passerelle, tests moteur, build, et contrat Cubefarm contre un vrai `cubefarm --demo`. Vercel n'est pas touché. |
| **Moteur de simulation pur** | `src/engine/sim.ts`, `ontology.ts`, `layout.ts`, `rides.ts` | Agents à besoins et rythmes, chaîne de valeur entre les 8 pavillons, énergie solaire, gouvernance au budget d'attention (GO groupé), construction d'enclaves, courses Liberty Ride. Déterministe, sauvegardable en JSON, **non branché à l'écran** : prêt à alimenter l'adaptateur `simulated`. |
| **Adaptateurs purs** | `src/engine/adapters/` | GitHub (lecture publique), Cubefarm (lecture + merge/QA/CEO/embauche via relais), Agent Office (lecture). Traductions pures, testées ; à brancher derrière `OrchestratorPort` si utile. |
| **Chaîne personnage** | `src/characters/b3Technician.ts`, `npm run export:character` | Modèle → squelette 18 os → 4 animations → GLB (pour Blender ou le jeu). Non utilisé à l'écran. |
| **Sonde de performance** | `src/world/PerfProbe.tsx`, `?perf`, `npm run perf` | Images/s, temps de trame, appels de dessin (toutes passes comptées). |
| **Tests** | `tests/engine/` (34 tests, `npm run test:engine`) | Les tests de la passerelle restent dans `npm test`. |

## Constat de la sonde

`?perf` sur le build actuel : **~5 270 appels de dessin par trame** (ombres et post-traitement compris). L'Ultimate
tenait sous 100 en fusionnant la géométrie statique par matériau et en instanciant ce qui se répète. C'est la piste
n° 1 pour la fluidité de la v1, sans changer son apparence (à faire dans une PR dédiée, vérifiée image par image).
