# SDD — Conception système

> Couche SPAD : L2 (SDD). Filtres appliqués : **Sobriété Intelligente** (moins de dépendances, moins d'octets,
> pas de serveur) et **Anti-Burnout** (le système protège l'attention du fondateur et le rythme des agents).

## 1. Couches

```mermaid
flowchart LR
  subgraph Navigateur
    direction TB
    UI[ui/hud.ts<br/>DOM, panneaux, radar] --> Main
    World[world/*<br/>three.js] --> Main
    Main[main.ts<br/>boucle, entrées, sauvegarde] --> Sim
    Sim[domain/sim.ts<br/>Civilization Engine] --> Onto[domain/ontology.ts + layout.ts + bd01]
    GH[adapters/github.ts] --> Sim
  end
  GH -- "GET /repos/:o/:r/issues (public, lecture seule)" --> API[(api.github.com)]
  Main -- "localStorage (10 s)" --> LS[(Sauvegarde locale)]
```

Règle de dépendance : `domain` n'importe ni three.js ni le DOM ; `world` et `ui` lisent l'état et n'y écrivent que
par les commandes du domaine (`decideOne`, `grantBatchGo`, `commissionEnclave`, `ingestLive`).

## 2. Boucle

```mermaid
sequenceDiagram
  participant R as requestAnimationFrame
  participant S as sim.tick
  participant A as Actors
  participant P as Player
  participant H as Hud
  R->>S: temps réel (≤ 0,5 s) × vitesse → pas de 5 min de jeu
  R->>A: pas fixe 1/30 s : agents, drones, enclaves, trafic, tram
  R->>P: pas fixe 1/30 s : avatar, véhicules, collisions de zone
  R->>H: horloge, badges, missions, énergie ; radar 1 image sur 3 ; panneau si signature changée
```

- Le temps économique suit l'horloge réelle même si le GPU ralentit ; la physique est sous-échantillonnée à 30 Hz.
- Le panneau n'est reconstruit que si sa signature change : les boutons restent cliquables, le DOM reste calme.

## 3. Civilization Engine (`domain/sim.ts`)

| Moteur | État | Règle principale |
| --- | --- | --- |
| Horloge | `minutes` | 1 s réelle = `speed` minutes ; aube → attention restaurée |
| Énergie | `energy` | solaire = kWc × sin(heure) ; demande = 18 kW + 1,2 kW/agent actif + 8 kW/chantier ; facteur de puissance 0,15–1 |
| Vie | `agents[].needs`, `activity` | utilité : repos si hors service ou énergie < 0,15 ; café si focus < 0,25 ; réunion si social < 0,2 ; hystérésis à 0,85 |
| Production | `work`, `inventory`, `packages` | une recette consomme ses intrants ; avance = f(focus, puissance) ; QA par un agent distinct ; 2 échecs → `blocked` + décision |
| Construction | `enclaves` | `awaiting_go` → GO → `building` (4 h de jeu à pleine puissance) → `operational` (+12 kWc, demande de leads ×1,5) |
| Commandement | `approvals`, `attention` | merge par défaut ; décision = 1 pt, GO groupé = 2 pts ; surcharge > 7 |

Générateur pseudo-aléatoire mulberry32 dans l'état : même graine ⇒ même histoire (testé), sauvegarde = un JSON.

```mermaid
stateDiagram-v2
  [*] --> backlog
  backlog --> in_progress: agent B3 libre du pavillon
  in_progress --> review: progression 100 %
  review --> merged: verdict QA OK (merge par défaut)
  review --> ready: verdict OK, merge par défaut désactivé
  review --> fix: 1er échec QA
  fix --> review
  review --> blocked: 2e échec QA → décision « Débloquer »
  blocked --> fix: GO (autre solveur)
  blocked --> partial: Non (résultat partiel conservé)
  merged --> [*]: livrable → drone → pavillon consommateur
```

## 4. Monde (`world/*`)

- `city.ts` : génération procédurale depuis `RINGS` ; instanciation (piliers, 480 panneaux solaires, 60 blocs de couronne,
  ~280 arbres, 144 lampadaires) ; matériaux de nuit pilotés par le ciel.
- `actors.ts` : 48 agents en 2 `InstancedMesh`, cible = activité ; lampes de pupitre ; drones en arc au-dessus du dôme ;
  enclaves qui montent ; 14 voitures autonomes ; tram à 3 voitures.
- `player.ts` : règles de zone du domaine (`walkable`, `navigableWater`, `zoneAt`) au lieu d'un maillage de collision.
- `sky.ts` : soleil = même fonction que la production solaire ; étoiles ; brouillard.

## 5. Sécurité et vérité

- `?live=` est validé (`owner/repo`, regex stricte) avant d'entrer dans un chemin d'URL ; aucun jeton, aucune écriture.
- Tout texte venu de GitHub passe par `esc()` avant le DOM ; les liens sortants ont `rel="noopener noreferrer"`.
- Les éléments LIVE ne sont ni sauvegardés ni avancés par la simulation ; ils sont relus au chargement.

## 6. Déploiement

Page statique (`dist/`). `vercel.json` désactive les déploiements des branches `claude/**` (quota du plan gratuit) :
seule `main` déploie. Aussi servable par Coolify, Dokploy, Nginx ou une clé USB (`npm run preview`).
