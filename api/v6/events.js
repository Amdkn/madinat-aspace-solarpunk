// ADR 0004 (V6) : la projection publique n'a pas de flux d'événements.
// 204 ferme l'EventSource sans reconnexion ; le panneau actualise toutes les 8 secondes.
export default async function events(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  return res.status(204).end();
}
