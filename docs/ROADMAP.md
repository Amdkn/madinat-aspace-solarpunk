# Feuille de route

Chaque étape : moins d'une journée, vérifiée sur l'artefact servi (`npm run verify`).

| Étape | Contenu | Preuve de « fait » |
| --- | --- | --- |
| **v2.0** (livré) | Civilization Engine, ville canonique, 5 modes de déplacement + parachute, Pont, Souk BD01, Mode Architecte, énergie, LIVE GitHub, journal R10 | 15 tests verts, 9 scénarios Playwright, 0 erreur console |
| **v2.1** (livré) | Adaptateur Cubefarm LIVE (ADR-006), courses Liberty Ride + balise de mission, couronne à 8 avenues (ADR-007), Galerie des Portails (Dunes, Planétarium, Grille) | 23 tests ; contrat contre un vrai `cubefarm --demo` ; 13 scénarios Playwright, 0 erreur |
| v2.1b | Adaptateur Agent Office (même forme qu'ADR-006) | test de contrat contre une instance Agent Office |
| v2.2 | Écritures réelles avec confirmation : merge au Gong, embauche, message au CEO ; reçu R10 lié à l'URL GitHub | écriture visible côté serveur démo |
| v2.3 | Blender Factory : lots 01–12 de l'Art Bible → GLB (LOD, collisions) remplaçant les primitives | taille des GLB, i/s mesurés sur GPU intégré |
| v2.4 | Intérieurs à étages (dollhouse, isolation d'étage), portails R&D jouables (Dunes solaires, Planétarium, Grille) | captures + navigation clavier |
| v2.5 | Visiteurs multi-joueurs (clients de la Marketplace) via Agent Office, hébergé sur Coolify | instance de test joignable |
| v2.6 | Économie réelle : offres BD01 → paiement → enclave (Stripe en mode test d'abord) | reçu de paiement test |
