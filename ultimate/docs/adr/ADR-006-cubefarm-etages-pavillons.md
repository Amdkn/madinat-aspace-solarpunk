# ADR-006 — Cubefarm en lecture seule, un étage = un pavillon

- Statut : adopté · 2026-12-14
- Contexte : la feuille de route v2.1 demandait un vrai moteur d'agents derrière la ville, sans forker ni réécrire
  Cubefarm (v1 ADR-001). Cubefarm 0.3.20 est publié sur npm et offre un mode `--demo` gratuit.
- Décision : `src/adapters/cubefarm.ts` écoute le WebSocket `/ws` (snapshot puis patchs), traduit par une fonction
  pure (`toCity`) et alimente la cité avec l'origine `cubefarm`. Étages 1 à 8 → Forge, Ops, Clients, Legal, Sales,
  Growth, Talent, Finance ; les étages au-delà de 8 sont ignorés. Une issue couverte par une PR ouverte n'apparaît
  qu'une fois (la PR). Verdict QA `needs-human` → `blocked`. Aucune commande n'est envoyée (ADR-005).
- Preuve : `npm run contract:cubefarm` contre un vrai `cubefarm --demo --floors 8` : 8 étages, 33 agents,
  240 éléments, 8 pavillons alimentés ; 4 tests unitaires sur la traduction.
- Conséquences : + la Forge montre de vrais agents au travail, à côté des agents simulés, sans confusion possible
  (halo émeraude, badge LIVE). − Le protocole Cubefarm n'est pas versionné : le test de contrat doit tourner à
  chaque montée de version.
