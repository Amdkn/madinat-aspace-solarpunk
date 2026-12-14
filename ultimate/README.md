# Madinat A'Space — Civilization Engine (v2)

**Le monde ouvert Solarpunk où l'on dirige une entreprise réelle, opérée par des agents.**
Bagdad de l'âge d'or × Apple Park × grammaire du monde ouvert × économie agentique.

> On ne conquiert pas une ville par la violence : on développe une civilisation par la connaissance,
> la coopération et la création de valeur.

Ce dépôt est la version « au-delà de Cubefarm et d'Agent Office ». Il réutilise la géométrie canonique, l'ontologie
des 8 pavillons et le catalogue BD01 de [`madinat-aspace-solarpunk`](https://github.com/Amdkn/madinat-aspace-solarpunk),
et l'Art Bible « Madinat A'Space » (Drive). Cubefarm et Agent Office montrent des agents qui travaillent.
Madinat v2 ajoute ce qu'ils n'ont pas : une **civilisation** autour d'eux.

| | Cubefarm | Agent Office | **Madinat v2** |
| --- | --- | --- | --- |
| Agents | Travaillent sur des issues | Pilotés dans des terminaux | **Vivent** : besoins, rythmes, café, réunions, retour à la villa le soir |
| Flux de travail | Issue → PR → QA → merge | PR depuis un bureau | **Chaîne de valeur entre 8 départements**, livrables portés par drones |
| Gouvernance | Le CEO débloque | L'humain embauche | **Budget d'attention du fondateur** : GO groupé, alerte de surcharge |
| Monde | Bureau 3D | Carte de bureau | **Ville ouverte** : à pied, supercar, glisseur, eVTOL, tram, parachute solaire ; courses Liberty Ride ; portails vers 3 mondes |
| Moteur d'agents | lui-même | lui-même | **Les deux** : simulation + Cubefarm LIVE branché ; merge réel au Gong d'Or, message au CEO |
| Construction | — | Cartes JSON | **Mode Architecte** : on commande une enclave au Souk, on la pose, elle se construit |
| Énergie | — | — | **Le soleil limite le calcul** : toitures, batterie, nuit sobre |
| Vérité | Mode démo | — | **Badge SIMULÉ / LIVE** sur toute donnée ; lecture GitHub réelle, jamais inventée |

## Lancer

```bash
npm ci
```

```bash
npm run dev
```

Puis ouvrir l'URL affichée. Paramètres : `?live=owner/repo` branche un dépôt GitHub public en lecture seule,
`?cubefarm=ws://127.0.0.1:4471/ws` branche un bureau Cubefarm (voir plus bas),
`?hour=21` règle l'heure, `?fresh=1` repart d'une cité neuve, `?seed=42` change la graine.

```bash
npm test
```

```bash
npm run build && npm run verify
```

`verify` sert le build, joue les scénarios (marche, supercar, eVTOL, parachute, journée ×60, Pont, pavillon,
Souk → Architecte, nuit), écrit les captures dans `docs/screenshots/` et échoue à la moindre erreur console.

## Brancher de vrais agents (Cubefarm)

```bash
SWARM_HOME=/tmp/cf npx cubefarm@0.3.20 --demo --floors 8 --agents 4 --port 4471 --no-open
```

Puis ouvrir `?cubefarm=proxy` (ou le Téléphone, touche P, champ « proxy »). Le serveur du jeu relaie Cubefarm
(`CUBEFARM_URL`, défaut `http://127.0.0.1:4471`) : lecture **et** écriture (ADR-008). Une PR validée par la QA, CI
verte, affiche « Merger au Gong » sur le Kanban de son pavillon ; un second clic confirme le vrai merge. Une URL
`ws://…/ws` directe reste en lecture seule. L'étage 1 devient la Forge ; ses agents
apparaissent sur un halo émeraude, leurs issues et PR sur le Kanban, badge LIVE. Sans `--demo`, c'est votre vrai
bureau. Vérification du contrat : `CUBEFARM_WS=ws://127.0.0.1:4471/ws npm run contract:cubefarm`.

## Commandes

| Touche | Action |
| --- | --- |
| ZQSD / WASD / flèches | Marcher, piloter |
| Souris (clic pour capturer) · molette | Caméra · zoom |
| Maj · Espace · C | Courir/turbo · sauter/monter · descendre (eVTOL) |
| F | Monter/descendre d'un véhicule ou du tram ; sauter en parachute depuis l'eVTOL au-dessus de 30 m |
| E | Interagir : pupitres de pavillon, Gong d'Or, Grand Souk, portails de la Forge |
| R | Accepter une course Liberty Ride (supercar : s'arrêter près du passager, puis de sa destination) |
| 5 6 7 8 · clic | Dans la Grille d'architecte : choisir une pièce · poser (clic droit : retirer) |
| Tab · J · P · B · H | Pont de commandement · Journal R10 · Téléphone (LIVE) · Mode Architecte · Aide |
| 1 2 3 4 | Vitesse ×1, ×10, ×60, pause |

## Carte du dépôt

```mermaid
flowchart TB
  subgraph L0["L0 — Domaine (TypeScript pur, testé)"]
    layout[layout.ts<br/>géométrie canonique] --- onto[ontology.ts<br/>8 pavillons · recettes · palette]
    onto --- bd01[bd01Catalogue.ts<br/>6 offres × 4 paliers × 8 capacités × 8 domaines]
  end
  subgraph L1["L1 — Civilization Engine"]
    sim[sim.ts<br/>Vie · Production · Construction · Commandement · Énergie]
  end
  subgraph ACL["Anti-corruption"]
    gh[adapters/github.ts<br/>LIVE lecture seule]
  end
  subgraph L2["L2 — Présentation (three.js + DOM)"]
    city[world/city.ts] --- actors[world/actors.ts] --- player[world/player.ts] --- sky[world/sky.ts]
    hud[ui/hud.ts]
  end
  L0 --> L1 --> L2
  gh --> sim
  main[main.ts<br/>racine de composition] --> L2
```

Documentation SPAD : [PRD](docs/PRD.md) · [SDD](docs/SDD.md) · [DDD](docs/DDD.md) · [ADR](docs/adr/) ·
[Art Bible v2](docs/ART_BIBLE.md) · [Feuille de route](docs/ROADMAP.md).

## Règles non négociables (héritées de SPEC-001)

1. Aucun faux succès : toute valeur vient d'une source réelle ou porte le badge **SIMULÉ**.
2. Aucune réduction de périmètre : 8 pavillons, BD01 complet.
3. Réutiliser plutôt que refaire : la géométrie, l'ontologie et le catalogue viennent du dépôt v1.
4. Souveraineté : une page statique, aucune clé, aucun service obligatoire.

Le mot « GTA » de l'Art Bible désigne un genre (monde ouvert, véhicules, missions) ; ce dépôt ne reprend aucun
nom, personnage, carte ni élément visuel d'un jeu existant (ADR-004).
