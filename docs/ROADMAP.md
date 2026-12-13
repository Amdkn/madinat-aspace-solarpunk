# Feuille de route

Chaque étape : moins d'une journée, vérifiée sur l'artefact servi (`npm run verify`).

| Étape | Contenu | Preuve de « fait » |
| --- | --- | --- |
| **v2.0** (livré) | Civilization Engine, ville canonique, 5 modes de déplacement + parachute, Pont, Souk BD01, Mode Architecte, énergie, LIVE GitHub, journal R10 | 15 tests verts, 9 scénarios Playwright, 0 erreur console |
| v2.1 | Porter `OrchestratorPort` + adaptateurs Cubefarm / Agent Office de la v1 vers `src/adapters/` ; un pavillon = un étage réel | test de contrat contre `cubefarm --demo` |
| v2.2 | Écritures réelles avec confirmation : merge au Gong, embauche, message au CEO ; reçu R10 lié à l'URL GitHub | écriture visible côté serveur démo |
| v2.3 | Blender Factory : lots 01–12 de l'Art Bible → GLB (LOD, collisions) remplaçant les primitives | taille des GLB, i/s mesurés sur GPU intégré |
| v2.4 | Intérieurs à étages (dollhouse, isolation d'étage), portails R&D jouables (Dunes solaires, Planétarium, Grille) | captures + navigation clavier |
| v2.5 | Visiteurs multi-joueurs (clients de la Marketplace) via Agent Office, hébergé sur Coolify | instance de test joignable |
| v2.6 | Économie réelle : offres BD01 → paiement → enclave (Stripe en mode test d'abord) | reçu de paiement test |
