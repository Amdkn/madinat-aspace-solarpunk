# ADR-001 — Un moteur de simulation pur, une vue three.js qui le lit

- Statut : adopté · 2026-12-13
- Contexte : la v1 mêlait données, état et rendu dans des composants React ; ses chiffres étaient des constantes.
- Décision : le Civilization Engine (`src/domain/sim.ts`) est du TypeScript pur, déterministe (graine dans l'état),
  sans three.js ni DOM. Le monde et le HUD lisent l'état et n'écrivent que par les commandes du domaine.
- Conséquences : + testable en millisecondes (15 tests), sauvegarde = JSON, rejouable ; + on peut changer de rendu
  (GLB, autre moteur) sans toucher aux règles. − deux représentations à garder alignées (positions visuelles dérivées).
