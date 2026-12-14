# SPEC-001 — Madinat Aspace Solarpunk · Spécifications v1

> Date : 2026-12-10 · Statut : spécification de travail · Couche SPAD : L2 (PRD + SDD), décisions dans les ADR.
> Domaines : **LD01 Carrière & Business** (Book · ENT-001 A'Space Marketplace) et **LD08 Impact & méta-projet**
> (Georgiou · domicile de conception d'A'Space).
> Sources Drive : Amadeus 02 (audit LD01–LD08), Amadeus 04 (plan 12WY et DoD C1–C5), Conception V5 « Le Rick's Verse »,
> PROJET_12WY_LD08, BD01 (6 offres × 4 paliers × 8 capacités). Références : Cubefarm, Agent Office
> (voir `analyse-cubefarm-agent-office.md`).

## 1. Mission (Rick · S1)

**Vision.** Madinat est le lieu où l'on dirige, en 3D, une entreprise réelle opérée par des agents : chaque pavillon
fait travailler de vrais agents (Claude Code, Codex, OpenCode…), chaque bâtiment de la ville est une entreprise
cliente, et l'on entre dans les applications qu'on construit pour les modifier de l'intérieur, à la voix.

**Ambition : dépasser les deux références, pas les rattraper.**

| | Cubefarm | Agent Office | Madinat (cible) |
| --- | --- | --- | --- |
| Monde intérieur | Bureau d'étage, bureaux d'agents, Kanban, CEO | Bureau, terminaux partagés, PR/issues, réunions | **Pavillons-départements** (8) + intérieur de chaque app (portails) |
| Monde extérieur | Ville décorative, toit, météo | Ville, garage, boucle panoramique | **Ville = portefeuille** : chaque bâtiment est une entreprise cliente, le souk est le catalogue réel |
| Construire | Les agents travaillent pour vous | Vous travaillez avec les agents | **On entre dans le produit et on le construit de l'intérieur** |
| Économie | Pièces de jeu | — | **Vraie économie** : offres BD01, paiements, reçus R10 |

**Non-négociables.**
1. Aucun faux succès : toute valeur affichée vient d'une source réelle ou porte le badge « SIMULÉ ».
2. Aucune réduction de périmètre : 8 pavillons, 6 offres × 4 paliers × 8 capacités × 8 domaines.
3. On réutilise, on ne refait pas : Cubefarm et Agent Office tournent comme moteurs (ADR-001).
4. Exécution en heures : aucune étape de plus d'une journée ; une itération dure quelques heures.
5. Souveraineté : lançable sur la machine du fondateur ou sur son VPS (Hostinger/Coolify), sans dépendance fermée obligatoire.

**Critères mesurables (fin du cycle).** Voir §6 (DoD C1–C5 et KPI).

**Hors périmètre.** Forker Cubefarm/Agent Office ; réimplémenter PTY, hooks, QA ou merge ; tout calcul financier par LLM ;
exposer un serveur sans authentification sur Internet.

## 2. Principes d'ambition (Félix Rieseberg)

La page source n'était pas joignable depuis la session ; ces quatre axes sont tirés de résumés publiés
de « How to be more ambitious: a tutorial for humans with models ».

| Axe | Application à Madinat |
| --- | --- |
| **Vitesse** | Étapes de 1 à 4 h, plusieurs agents en parallèle, merge automatique quand QA et CI sont verts. |
| **Altitude** | On confie des résultats, pas des tâches : « chaque pavillon montre toujours l'état réel de son étage », pas « corrige le bug du badge ». |
| **Profondeur** | L'agent qui construit n'évalue pas son travail : QA par un autre agent (modèle Cubefarm), preuve par capture et reçu R10. Avant chaque étape, l'agent écrit ce qu'un expert du domaine ferait en premier. |
| **Étendue** | On attaque aussi ce qui est hors de nos compétences : audio, 3D, économie, juridique (par des agents dédiés), sans réduire le périmètre. |

## 3. Exigences fonctionnelles (PRD)

### 3.1 Moteur (P0)
- **F-01** `OrchestratorPort` unique entre le store et toute source d'agents ; adaptateurs `simulated`, `cubefarm`, `agentOffice`.
- **F-02** Badge « SIMULÉ » sur toute donnée de l'adaptateur `simulated`.
- **F-03** Adaptateur `cubefarm` : snapshot puis patchs `agents`, `repo(s)`, `qa`, `ceo`, `notify`, `usage`, `ops`, `ticker`.
- **F-04** 8 pavillons ↔ 8 étages (dépôts) ; touche `N` = agent réel qui attend le plus longtemps.

### 3.2 Monde intérieur (P1) — égaler puis dépasser
- **F-10** Pupitre = terminal réel de l'agent (lecture en direct, saisie, `Esc` pour interrompre).
- **F-11** Mur Kanban = issues et PR GitHub ; peler un post-it (`G`) et le poser sur un pupitre = assignation.
- **F-12** Gong d'Or = merge réel ; Escrow S0 = verdict QA sur le commit exact.
- **F-13** Moniteur de prévisualisation (bureau et téléphone) de l'app de l'étage et de chaque PR.
- **F-14** Smartphone `P` = A0 Amadeus (agent PDG) : chat, voix `V` (dictée), synthèse vocale.
- **F-15** Lobby de recrutement = demandes d'embauche réelles (fournisseur, modèle, effort, local ou cloud).

### 3.3 Monde extérieur (P2) — ce que les références n'ont pas
- **F-20** Ville = portefeuille : un bâtiment par entreprise (ENT-001 Marketplace, OMK Office, Liberty Ride), son état réel sur la façade.
- **F-21** Souk = catalogue BD01 en 3D : 6 étals d'offres, 4 paliers, 8 capacités ; chaque achat mène à un vrai lien de paiement (GO).
- **F-22** Véhicules = agents en transit entre projets ; eVTOL = agents cloud (Upstash Box), quai d'amarrage visible.
- **F-23** Cycle solaire sur l'heure réelle, météo locale, time-lapse qui rejoue le journal réel.
- **F-24** Bayt al-Hikma = Mission Control : merges/jour, lead time, attente QA, coût, usage.

### 3.4 Construire de l'intérieur (P3) — le dépassement
- **F-30** Tableau-portail = un projet/app ; y entrer charge l'app vivante, rechargée à chaud pendant qu'on y est.
- **F-31** Dans un portail, la voix (`V`) ou le texte (`T`) part à un agent avec l'étiquette du projet ; il ne modifie que ce dossier.
- **F-32** `Esc` ouvre un menu (dernière réponse de l'agent, sortie sûre) ; on ne reste jamais coincé.
- **F-33** Mode Architecte `B` = écritures réelles dans le monde : Madinat se construit lui-même.
- **F-34** Agents inactifs vivants : café, souk, pause ; ils reviennent quand une tâche arrive.

### 3.5 Partage et souveraineté (P4)
- **F-40** Adaptateur `agentOffice` : comptes, mot de passe, plusieurs abonnements.
- **F-41** Présence des visiteurs, voix WebRTC, tableau blanc partagé.
- **F-42** Déploiement VPS (Coolify) derrière Tailscale ou tunnel SSH, jamais ouvert sans authentification.
- **F-43** Vue 2D `/lite` pour téléphone.

### 3.6 Économie réelle (P5 · $1M Weekend · LD01)
- **F-50** Offre « Pavillon Madinat » = MKT-03 (agents) + MKT-02 (entreprise en boîte) vécue en 3D, aux paliers BD01.
- **F-51** Landing + liens Stripe par palier (GO : paiement réel).
- **F-52** Un pavillon client livré (OMK ou Liberty Ride) sur ses vrais dépôts.

### 3.7 Preuve (P6 · LD08)
- **F-60** Un reçu R10 par action d'agent qui change l'état (merge, verdict QA, embauche), chaîné sur `aspace.tape`.
- **F-61** Beth : aucun nouveau dispatch entre 00 h et 05 h (sessions en pause, pacing).
- **F-62** Les 4 kill-switches Jerry visibles dans le monde (jauge d'harmonie).
- **F-63** Scorecard 12WY hebdomadaire générée à partir des événements réels.

## 4. Exigences non fonctionnelles
- **NF-01 Performance** : ≥ 50 i/s sur portable intégré ; chunks découpés par mode (aucun > 500 ko gzip).
- **NF-02 Sécurité** : rien n'écoute hors de 127.0.0.1 sans authentification ; secrets jamais dans le dépôt.
- **NF-03 Réversibilité** : chaque merge est un merge commit réversible ; adaptateurs interchangeables.
- **NF-04 Vérité** : tests de contrat contre `cubefarm --demo` (état isolé) ; captures Playwright sur l'URL servie.
- **NF-05 Sobriété** : pas de nouveau back-end maison ; un adaptateur = un fichier testé.

## 5. Architecture (SDD)

```mermaid
flowchart TB
  subgraph Madinat["Madinat (R3F + Zustand)"]
    IW[Monde intérieur<br/>pavillons · pupitres · Kanban · gong]
    EW[Monde extérieur<br/>ville-portefeuille · souk · véhicules]
    PW[Portails<br/>apps vivantes]
    S[(useWorldStore)]
    IW & EW & PW --> S --> P{{OrchestratorPort}}
  end
  P --> SIM[simulated]
  P --> CF[cubefarm]
  P --> AO[agentOffice]
  CF --> CFS[cubefarm serveur<br/>CEO · QA · auto-merge]
  AO --> AOS[agent-office serveur<br/>comptes · voix · VPS]
  CFS & AOS --> AG[Agents CLI<br/>local ou Upstash Box]
  AG --> GH[(GitHub)]
  P --> TAPE[(aspace.tape<br/>reçus R10)]
  EW --> PAY[Liens Stripe<br/>GO]
```

## 6. Definition of Done (grille A'Space C1–C5) et KPI

| Critère | Pour Madinat |
| --- | --- |
| C1 Canon | Cette spec et les ADR versionnés dans le dépôt |
| C2 Instance | Projet suivi dans ClickUp, Notion et Airtable, avec fenêtre 12WY et responsable |
| C3 Boucle | Une itération complète : issue → agent → QA → merge → reçu R10 relu |
| C4 Mesure | Merges d'agents vs interventions humaines, par semaine |
| C5 Levier | Interventions du fondateur ÷ 10 sur 3 semaines |

KPI : merges/jour, lead time issue→merge, % de valeurs affichées réelles (cible 100 %), 1er paiement « Pavillon Madinat ».

## 7. Plan (résumé)

Le plan détaillé, phase par phase et étape par étape en heures, est dans ClickUp
(« A'Space Vibe Project Management » → « 06 — Madinat Aspace Solarpunk »), avec les mêmes identifiants dans Airtable
(Work Graph, `MAD-P0` … `MAD-P6`) et Notion.

| Phase | Contenu | Heures | Semaine 12WY |
| --- | --- | --- | --- |
| P0 | Moteur branché | 5 | S09 |
| P1 | Monde intérieur ≥ références | 13 | S09–S10 |
| P2 | Monde extérieur = portefeuille | 12 | S10 |
| P3 | Construire de l'intérieur | 12 | S10–S11 |
| P4 | Multijoueur et souverain | 12 | S11 |
| P5 | $1M Weekend | 48 h calendaires | S11 (week-end) |
| P6 | Preuve LD08 (en continu) | 7 | S09–S12 |
