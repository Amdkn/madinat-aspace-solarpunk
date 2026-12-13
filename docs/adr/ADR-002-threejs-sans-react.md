# ADR-002 — three.js direct, DOM natif, pas de React

- Statut : adopté · 2026-12-13
- Contexte : la v1 (React Three Fiber, drei, postprocessing, xterm…) pesait 527 ko gzip en un seul bundle.
- Décision : une seule dépendance d'exécution (`three`). HUD en DOM natif avec rendu par signature.
- Conséquences : + 22 ko gzip d'application + 126 ko de three.js, démarrage rapide, Sobriété. − les composants
  React de la v1 (terminaux xterm, portails) seront réintégrés comme modules chargés à la demande, pas en bloc.
