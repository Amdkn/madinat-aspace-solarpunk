# ADR-003 — La gouvernance est dimensionnée par l'attention du fondateur

- Statut : adopté · 2026-12-13
- Contexte : tout ce qui attend une validation n'est jamais validé ; l'attention du fondateur est la ressource rare.
- Décision : merge par défaut (le rôle du fondateur est de pouvoir revenir en arrière). Ne remontent que l'irréversible
  (construction) et les déblocages après deux échecs QA. Budget de 6 points restauré à l'aube ; 1 point par décision,
  2 points pour un GO groupé de toute la file ; alerte de surcharge au-delà de 7 décisions.
- Conséquences : + le jeu enseigne la règle qu'il applique ; + aucune file de ratification qui pourrit.
  − un mauvais merge automatique se corrige après coup (journal R10 pour retrouver quoi annuler).
