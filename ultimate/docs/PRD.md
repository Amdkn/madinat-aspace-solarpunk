# PRD — Madinat A'Space v2 « Civilization Engine »

> Couche SPAD : L2 (PRD). Date : 2026-12-13. Sources : Art Bible « MADINAT A'SPACE — GTA SOLARPUNK » (Drive,
> 2026-12-10), SPEC-001 et `analyse-cubefarm-agent-office.md` du dépôt v1, catalogue BD01.

## 1. Problème

La v1 est une belle peau 3D sans moteur : ses chiffres viennent de constantes. Cubefarm et Agent Office ont un
moteur d'agents mais pas de monde. Aucun des trois ne répond à la question de l'Art Bible : *comment gérer une
entreprise réelle avec la liberté et le plaisir d'un monde ouvert, sans s'épuiser ?*

## 2. Vision

Cinq moteurs de jeu, chacun traduit en fonction d'entreprise (Art Bible §12) :

| Moteur | Référence de genre | Dans Madinat | Livré dans ce dépôt |
| --- | --- | --- | --- |
| Immersion | monde ouvert | circuler, explorer, changer de véhicule | marche, supercar, glisseur, eVTOL, tram, parachute solaire |
| Vie | simulation de vie | les agents ont des rythmes et des besoins | énergie, focus, social ; café, réunion, villa la nuit |
| Production | jeu d'usine | flux de valeur entre départements | 8 recettes chaînées, stocks, drones de livraison |
| Construction | city-builder | l'entreprise s'étend dans la ville | Souk → Mode Architecte → GO → chantier → enclave opérationnelle |
| Commandement | passerelle de vaisseau | le capitaine supervise | Pont, Gong d'Or, budget d'attention, GO groupé |
| *Énergie (ajout)* | solarpunk | sobriété physique du calcul | toitures, batterie, ralentissement la nuit |

## 3. Exigences

### P0 — livrées et testées
- **U-01** Ville canonique : rayons de `worldLayout.ts` v1 (dôme 36,5 m … limite 218 m), 4 ponts, 8 pavillons, boulevard, tram, couronne, villas, Porte Royale Sud, Grand Souk SE.
- **U-02** Déplacements : à pied (eau franchissable seulement sur les ponts), supercar (hors dôme, pavillons et ponts), glisseur (lagon seulement), eVTOL (3D), tram (circulaire), parachute (depuis l'eVTOL > 30 m).
- **U-03** 48 agents (8 × VP + 4 B3 + QA) visibles, dont l'activité vient de la simulation.
- **U-04** WorkGraph : backlog → en cours → QA (agent distinct) → livré ; correction après un échec ; **blocage et escalade après deux échecs** ; statut **Partiel** de premier rang.
- **U-05** Chaîne de valeur Sales → Legal → Forge → Ops → Clients → Finance ; Growth et Talent en source continue.
- **U-06** Gouvernance : merge par défaut ; seules les décisions irréversibles (construction) et les déblocages remontent ; 1 décision = 1 point d'attention, **GO groupé = 2 points** ; alerte serein / chargé / surcharge ; attention restaurée à l'aube.
- **U-07** Énergie : production solaire = f(heure), demande = f(agents actifs, chantiers), batterie ; le travail ralentit si la batterie est vide la nuit.
- **U-08** Souk : 6 offres × 4 paliers BD01 complets ; commande → Mode Architecte → parcelle valide → enclave en attente de GO.
- **U-09** Badge SIMULÉ permanent ; badge LIVE pour les éléments GitHub ; la simulation **n'avance jamais** un élément LIVE.
- **U-10** Journal R10 horodaté et sourcé, export JSON ; sauvegarde locale toutes les 10 s.
- **U-11** HUD : radar des anneaux, missions = vraies décisions, énergie, horloge, vitesses ×1/×10/×60/pause.

### P0 v2.1 — livrées et testées
- **U-12** Cubefarm LIVE en lecture seule : étages → pavillons, issues/PR/QA → Kanban, agents réels visibles (ADR-006).
- **U-13** Missions balisées : balise lumineuse, ligne radar, distance ; priorité course active, puis Gong d'Or.
- **U-14** Liberty Ride : offre de course (6h–23h, expire après 90 min), prise en charge et dépose en supercar arrêtée, retard = demi-tarif, registre SIM.
- **U-15** Couronne franchissable par 8 avenues seulement (ADR-007).
- **U-16** Galerie des Portails : Dunes solaires (contre-la-montre, record sauvegardé), Planétarium (WorkGraph en holons), Grille d'architecte (kit modulaire).

### P0 v2.2 — livrées et testées
- **U-17** Écritures Cubefarm par relais de même origine (ADR-008) : merge réel au Gong d'Or (QA passée, CI verte, double clic), message au CEO ; reçu LIVE au journal.
- **U-18** Collisions de bâtiments (boîtes orientées du domaine) : villas, siège Liberty Ride, piliers des portes, fontaines, enclaves construites.
- **U-19** Avatar A0 articulé (prompt 16) avec cycle de marche et pose parachute ; tours à vent et fontaines qanat.
- **U-20** Écran d'ouverture sur un survol de la cité.

### P1 — prochaines itérations (voir ROADMAP)
- **U-21b** Adaptateur Agent Office derrière la même forme que Cubefarm.
- **U-21** Écriture réelle protégée : merge depuis le Gong, embauche, avec confirmation et reçu.
- **U-22** Assets GLB de la Blender Factory à la place des primitives (Art Bible §11, L3).
- **U-23** Intérieurs à étages (dollhouse), portails R&D jouables.
- **U-24** Multi-joueur (visiteurs clients) via Agent Office.

## 4. Critères d'acceptation

| Critère | Preuve |
| --- | --- |
| Moteur correct et déterministe | `npm test` : 15 tests (géométrie, périmètre BD01, déterminisme, rythme jour/nuit, chaîne, escalade, GO, construction, surcharge, LIVE intouchable, sauvegarde, adaptateur) |
| Monde jouable sans erreur | `npm run verify` : 9 scénarios sur le build servi, 0 erreur console, captures dans `docs/screenshots/` |
| Poids sobre | build : 22 ko gzip d'application + 126 ko gzip de three.js (v1 : 527 ko gzip) |
| Performance | cible SPEC : ≥ 50 i/s sur GPU intégré — **non mesurée ici** (le banc de test tourne en rendu logiciel CPU, 7 i/s) ; à mesurer sur la machine du fondateur |

## 5. Hors périmètre

Violence, armes, poursuites policières ; tout calcul financier par LLM ; toute écriture GitHub sans confirmation ;
reprise de nom, personnage, carte ou visuel d'un jeu existant.
