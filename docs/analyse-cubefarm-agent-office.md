# Analyse : Cubefarm × Agent Office → Madinat Aspace

> Statut : analyse + ADR-001. Date : 2026-12-10. Sources lues : `leonvanzyl/cubefarm` @ `157efde` (2026-10-22),
> `AgentSystemLabs/agent-office` @ `852e2ab` (2026-10-08), `madinat-aspace-solarpunk` @ `aa515a3` (2026-11-27).
> Les deux références sont sous licence MIT.

## 1. Constat en une phrase

Madinat est **une peau 3D sans moteur** : tout ce qu'elle montre (agents, ops/sec, Stripe « vérifié », escrow,
gong, recrues) vient de constantes (`src/data/madinatOntology.ts`) et d'un store Zustand local. Cubefarm et Agent
Office sont **le moteur sans la peau solarpunk** : de vrais agents CLI (Claude Code, Codex, OpenCode…) dans de
vrais terminaux, branchés sur GitHub. Le chemin le plus sobre n'est pas de réécrire un orchestrateur, mais de
**brancher Madinat sur l'un d'eux** derrière une couche d'adaptation.

## 2. Les trois dépôts côte à côte

| | **Cubefarm** | **Agent Office** | **Madinat** (aujourd'hui) |
| --- | --- | --- | --- |
| Promesse | Une équipe d'agents traite tes issues GitHub de bout en bout : build → QA navigateur → merge | Un bureau partagé où des humains *pilotent* des agents dans des terminaux | Monde ouvert solarpunk : 8 pavillons-départements, véhicules, marketplace |
| Rendu 3D | **React Three Fiber + Zustand + Vite** | three.js « nu » + DOM, sans React | **React Three Fiber + Zustand + Vite** |
| Back-end | Node, WebSocket `/ws`, REST `/api/*`, hooks Claude Code | Node, node-pty + xterm headless, WS, hooks loopback, serveur MCP `agent-office` | **Aucun** |
| Agents | Claude Code (défaut, CEO), Codex, OpenCode ; modèles locaux (ollama, lmstudio…) | Claude Code, Codex, OpenCode, Grok, Muse, DeepSeek Harness, Pi, Cursor | Simulés (`DepartmentStream`) |
| Autonomie | **Haute** : auto-assign, QA par un autre agent, auto-merge du commit validé, CEO qui débloque | Moyenne : l'humain embauche, prompte, ouvre la PR ; agents qui gèrent des agents via MCP | — |
| Multi-utilisateur | Visiteurs, mais pas d'authentification (`--host` ouvre sans login) | **Oui** : mot de passe, comptes, invitations, voix/WebRTC, tableau blanc partagé | Non |
| Déploiement | Local (`npx cubefarm`), agents cloud via Upstash Box | **Souverain** : scripts AWS, Azure, Railway, Fly, Dokploy, Coolify, tout Ubuntu/Debian | Local (`vite`) |
| Mode démo | **`--demo`** : faux GitHub, faux agents, coût zéro | non | tout est démo |
| Extensibilité | Thèmes, décor | **Cartes JSON** (`.agent-office/maps/`) : château, station spatiale, les vôtres | Mode Architecte (`B`) |
| Tests | vitest + Playwright e2e, très couvert | `node --test` + tests de cartes | `scripts/verify_visuals.mjs` |

### Ce que chacun apporte à Madinat

**Cubefarm — à reprendre en premier (même stack).**
- Le **protocole typé** `ServerEvent` / `ClientEvent` (`shared/types.ts`) : `snapshot`, `agents` (patchs groupés),
  `qa`, `ceo`, `usage`, `ticker`, `notify`… Il se consomme directement dans un store Zustand comme celui de Madinat.
- Le **cycle de vie d'une issue** (backlog → in progress → QA → fix → merge) : c'est exactement ce que Madinat met
  en scène avec le Gong d'Or, l'Escrow `S0` et les recrues, mais en vrai.
- Le **mode `--demo`** : Madinat peut se développer contre un vrai serveur, sans coût ni risque.
- Des motifs UX que Madinat a déjà copiés (touche `N`, téléphone `P`, time-lapse 60×/600×) : la sémantique existe
  côté serveur, il suffit de la brancher.

**Agent Office — à reprendre pour le partage et l'hébergement.**
- Statuts de worker fins (`starting | idle | working | needs_input | done | exited | offline`) et
  `WorkerAction` (`read | edit | test | web | failing`) : un vocabulaire visuel direct pour les pupitres des pavillons.
- **Authentification et multi-joueur** (comptes, voix, partage d'écran) : nécessaire si Madinat devient un lieu
  partagé avec les clients de la Marketplace.
- **Déploiement souverain** clé en main (Coolify, Dokploy, Ubuntu) : cohérent avec une architecture « Low-Tech ».
- **Serveur MCP** : un agent peut embaucher/renvoyer d'autres agents — c'est le « VP de département » de Madinat.
- Le concept de **carte** : il valide l'idée « un pavillon = un étage = un dépôt ».

## 3. Écarts constatés dans Madinat (à corriger)

1. **Licence** : 5 modèles GLB (`desk_props`, `dog-shiba`, `kitchen`, `lounge`, `plants`) sont des copies à
   l'identique d'Agent Office, sans mention MIT. → corrigé dans cette PR (`THIRD_PARTY_NOTICES.md`).
2. **Faux succès affiché** : l'UI affiche des chiffres et des confirmations qui ne correspondent à aucune écriture
   réelle (« Stripe Settlement #TX-9021 vérifié (12ms · 200 OK) », « 14 290 ops/sec », escrow signé). Tant que la
   source est simulée, l'interface doit le dire (badge « SIMULÉ »), puis afficher la vraie donnée une fois branchée.
3. **Couplage** : la donnée métier (`madinatOntology.ts`) est importée directement par le store et les vues ; aucun
   point de branchement pour une source réelle.
4. **Poids** : un seul bundle de 1,66 Mo (527 ko gzip) ; à découper (`import()` par mode : jardin, desktop, 3D, inspecteur).
5. **README** : le chemin de lancement est un chemin Windows local ; remplacer par `npm ci && npm run dev`.

## 4. ADR-001 — Madinat devient un client d'orchestrateur, pas un orchestrateur

**Contexte.** Réécrire l'orchestration (PTY, hooks, worktrees, QA, merge, limites d'usage) représente des mois de
travail déjà faits, testés et sous MIT dans Cubefarm et Agent Office. Le filtre « Sobriété Intelligente » exclut de
les refaire ; le filtre « Anti-Burnout » exclut de maintenir un fork complet.

**Décision.**
1. Madinat garde son moteur R3F et son identité solarpunk.
2. On introduit un **port** `OrchestratorPort` (couche anti-corruption, au sens DDD) entre le store et toute source
   d'agents. Le domaine Madinat (Département, Flux d'agent, Mission, Escrow) ne parle que ce langage.
3. Trois adaptateurs, dans cet ordre :
   - `simulated` : l'ontologie actuelle, inchangée, explicitement étiquetée « simulé » ;
   - `cubefarm` : WebSocket `/ws` + REST `/api/*`, développé et vérifié contre `cubefarm --demo` ;
   - `agentOffice` : plus tard, pour l'hébergement partagé et multi-utilisateur.
4. On **ne forke pas** les références : on les exécute telles quelles, à côté (processus séparé).

**Conséquences.** + Vraie donnée rapidement, coût de maintenance minimal, choix de moteur réversible.
− Dépendance à un protocole tiers non versionné (Cubefarm le dit lui-même) : l'adaptateur doit être petit et
couvert par un test de contrat sur le mode démo.

```mermaid
flowchart LR
  subgraph Madinat["Madinat (navigateur)"]
    V[Vues R3F : pavillons, pupitres, gong, téléphone] --> S[(useWorldStore)]
    S --> P{{OrchestratorPort}}
  end
  P --> A1[Adaptateur simulated<br/>madinatOntology.ts]
  P --> A2[Adaptateur cubefarm]
  P -.plus tard.-> A3[Adaptateur agentOffice]
  A2 -- "WS /ws · REST /api" --> CF[cubefarm serveur<br/>--demo en dev]
  A3 -- "WS + auth" --> AO[agent-office serveur<br/>VPS souverain]
  CF --> CLI1[Claude Code / Codex / OpenCode]
  AO --> CLI2[Claude Code / Codex / OpenCode / …]
  CF --> GH[(GitHub : issues, PR)]
  AO --> GH
```

## 5. Correspondance des domaines (DDD)

| Madinat (langage ubiquitaire) | Cubefarm | Agent Office |
| --- | --- | --- |
| Pavillon / Département (8) | Étage = `RepoView` (un dépôt) | Étage = un dépôt |
| `DepartmentStream` (agent au pupitre) | `AgentView` (+ `activity`, `costUsd`) | `WorkerInfo` |
| `needsHuman` / touche `N` | requête d'approbation, `notify` | `status: 'needs_input'`, `waitingSince` |
| Recrue IA (`hireRecruit`) | `HireRequestView` (`/api/requests/:id/approve`) | embauche d'un worker sur un bureau |
| Escrow `S0` signé | QA validée (`qa` verdict) sur le commit exact | PR ouverte depuis le bureau |
| Gong d'Or | merge (`/api/repos/:repo/pulls/:n/merge`) + gong | — |
| `A0 Amadeus` (chat téléphone) | CEO (`/api/ceo/message`, `ceo`) | agent gestionnaire via MCP |
| `opsPerSec`, `efficiencyDelta` | `ops`, `usage`, `progress` (vraies métriques) | `usage` |
| Time-lapse 60× / 600× | journal + replay (`/api/journal/*`) | — |

```mermaid
stateDiagram-v2
  state "En cours" as EnCours
  state "Besoin humain (touche N)" as BesoinHumain
  state "Prêt à merger (Escrow S0 signé)" as PretAMerger
  state "Mergé (Gong d'Or)" as Merge
  [*] --> Backlog: issue GitHub
  Backlog --> EnCours: auto-assign / recrue
  EnCours --> QA: PR ouverte
  QA --> Correction: verdict échec
  Correction --> QA
  QA --> PretAMerger: verdict OK
  PretAMerger --> Merge: checks verts
  EnCours --> BesoinHumain: question / permission
  BesoinHumain --> EnCours
  Merge --> [*]
```

## 6. Feuille de route (chaque étape vérifiée sur l'artefact servi)

| Étape | Contenu | Preuve de « fait » |
| --- | --- | --- |
| **0** (cette PR) | Analyse, ADR-001, mentions MIT | `npm run build` vert ; fichiers présents |
| **1** | `src/bridge/OrchestratorPort.ts` + adaptateur `simulated` ; le store passe par le port ; badge « SIMULÉ » sur toute donnée fictive | build vert ; capture Playwright du badge |
| **2** | Adaptateur `cubefarm` (snapshot + patchs `agents`, `repo`, `qa`, `notify`) ; 8 pavillons ↔ 8 étages ; `N` = vrai agent en attente | test de contrat contre `cubefarm --demo` sur un `SWARM_HOME` isolé ; capture d'un vrai agent démo dans un pavillon |
| **3** | Actions réelles : embaucher, message au CEO, merge depuis le gong (avec confirmation) | écriture visible côté serveur démo |
| **4** | Découpage du bundle par mode ; README de lancement | taille des chunks |
| **5** | Adaptateur `agentOffice` pour l'hébergement partagé (Coolify / Dokploy) | instance de test joignable |

Hors périmètre volontaire : forker Cubefarm ou Agent Office, réimplémenter PTY/hooks/QA, exposer un serveur sans
authentification sur Internet (Cubefarm n'en a pas : passer par Tailscale ou par Agent Office).
