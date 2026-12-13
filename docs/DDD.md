# DDD — Langage ubiquitaire et contextes

> Couche SPAD : L1/L2 (DDD). Le code parle ce langage ; les adaptateurs traduisent le reste.

## Contextes délimités

```mermaid
flowchart LR
  subgraph Cite["Contexte Cité (cœur)"]
    Pavillon --- Agent
    Pavillon --- Livrable
    Livrable --- Drone
    Enclave --- Parcelle
  end
  subgraph Gouv["Contexte Gouvernance"]
    Decision --- Attention
    Decision --- Gong[Gong d'Or]
  end
  subgraph Eco["Contexte Économie"]
    Offre[Offre BD01] --- Palier --- Capacite[Capacité]
  end
  subgraph Ext["Contextes externes"]
    GitHub
    Cubefarm
    AgentOffice[Agent Office]
  end
  Cite --> Gouv
  Eco --> Cite
  GitHub -. "ACL : adapters/github.ts" .-> Cite
  Cubefarm -. "ACL v1 : orchestrator/cubefarm*" .-> Cite
  AgentOffice -. "ACL v1 : orchestrator/agentOffice*" .-> Cite
```

## Glossaire

| Terme | Sens | Code |
| --- | --- | --- |
| Pavillon | Un des 8 départements de l'anneau 2 ; produit un type de livrable | `Pavilion`, `PAVILIONS` |
| Agent | Membre d'un pavillon : VP, B3 (exécutant) ou QA (relecteur indépendant) | `Agent` |
| Besoins | Énergie, focus, social ; décident l'activité | `Agent.needs` |
| Élément de travail | Une unité de la WorkGraph, avec sa source | `WorkItem` |
| Recette | Ce qu'un pavillon consomme pour produire | `RECIPES` |
| Livrable | Élément livré ; part en drone vers le pavillon consommateur | `Package` |
| Gong d'Or | Livraison (merge) ; aussi le lieu des décisions | journal `gong` |
| Décision | Demande d'arbitrage au fondateur ; peut être irréversible | `Approval` |
| Attention | Budget de décisions du fondateur, restauré à l'aube | `CityState.attention` |
| GO groupé | Toutes les décisions en une fois, pour 2 points | `grantBatchGo` |
| Enclave | Entreprise cliente bâtie sur une parcelle, issue d'une offre BD01 | `Enclave` |
| Source | `sim` (badge SIMULÉ) ou `live` (lu dans un système réel) | `Source` |
| Journal R10 | Reçus horodatés et sourcés de tout ce qui arrive | `JournalEntry` |

## Correspondance avec les références

| Madinat v2 | Cubefarm | Agent Office | GitHub |
| --- | --- | --- | --- |
| Pavillon | Étage (dépôt) | Étage | Label `pavilion:<id>` ou mots-clés |
| Élément `backlog` / `in_progress` | Issue backlog / assignée | — | Issue ouverte sans / avec assigné |
| `review` | QA en cours | PR ouverte | PR ouverte |
| `merged` | Merge | — | PR fusionnée ou issue fermée |
| `blocked` → Décision | Demande d'aide au CEO | `needs_input` | Label `blocked` |
| `partial` | Partial | — | PR fermée sans fusion |
