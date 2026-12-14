# ADR-008 — Écrire dans Cubefarm par un relais de même origine, en deux clics

- Statut : adopté · 2026-12-14 · remplace partiellement ADR-005 (« aucune écriture »)
- Contexte : le Gong d'Or doit merger pour de vrai. Cubefarm n'envoie aucun en-tête CORS : un navigateur ne peut
  pas lui écrire depuis une autre origine.
- Décision :
  1. Les serveurs `vite` (dev) et `vite preview` relaient `/cubefarm/*` (HTTP et WebSocket) vers `CUBEFARM_URL`
     (défaut `http://127.0.0.1:4471`). `?cubefarm=proxy` lit **et** écrit par ce relais ; une URL `ws://` directe
     reste en lecture seule.
  2. Écritures permises : merge d'une PR au statut **prêt** (QA passée **et** CI non rouge), message au CEO.
  3. Chaque écriture demande un second clic de confirmation ; le succès n'est affiché que si Cubefarm répond `ok`,
     et la réponse brute est écrite au journal R10 avec la source LIVE.
- Preuve : `npm run verify` merge une vraie PR de `cubefarm --demo` (réponse 200, statut passé à « livré »).
- Conséquences : + Gong d'Or = merge réel, sans serveur maison ni clé. − Les écritures n'existent que là où le relais
  tourne (poste du fondateur, VPS) ; la page statique publiée reste en lecture seule, volontairement.
