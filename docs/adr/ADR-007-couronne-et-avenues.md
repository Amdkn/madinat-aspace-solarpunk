# ADR-007 — La couronne extérieure est un mur percé de huit avenues

- Statut : adopté · 2026-12-14
- Contexte : avec les courses Liberty Ride, la voiture traversait les immeubles de la couronne.
- Décision : la règle est dans le domaine (`crownPassable`, `walkable`) et non dans un maillage de collision :
  la couronne ne se franchit qu'à ±6° des multiples de 45° (les 2 portes et 6 passages), à pied comme en voiture.
  Le rendu retire les blocs sur ces avenues.
- Conséquences : + itinéraires lisibles, comme dans un monde ouvert ; zéro coût de calcul ; testé.
  − Les autres bâtiments (villas, souk) restent traversables tant que les GLB et leurs collisions n'existent pas.
