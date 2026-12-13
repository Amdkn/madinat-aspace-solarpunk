# ADR-005 — SIMULÉ ou LIVE, jamais entre les deux

- Statut : adopté · 2026-12-13
- Contexte : la v1 affichait des confirmations sans écriture réelle (« Stripe Settlement vérifié », « 14 290 ops/sec »).
- Décision : chaque élément et chaque entrée du journal porte une `source`. Les éléments `live` (GitHub, lecture
  publique) ne sont jamais avancés, sauvegardés ni modifiés par la simulation ; ils sont relus à chaque chargement.
  Les compteurs simulés (énergie, livraisons) portent le badge SIM. Aucune écriture externe dans cette version.
- Conséquences : + confiance : ce qui est marqué LIVE est vrai à l'instant de la lecture. − la valeur réelle dépend
  des adaptateurs d'écriture (Cubefarm, Agent Office) prévus en P1, avec confirmation et reçu.
