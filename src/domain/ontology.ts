// L0 — Ubiquitous language of Madinat (DDD). The eight Business OS pavilions keep the canonical ids, angles,
// codes and colours of madinat-aspace-solarpunk/src/data/madinatOntology.ts. Leads are named by role only
// (ADR-004): the Art Bible asks for "professional agents rather than costumed superheroes", and third-party
// characters do not belong in an original world.

export type PavilionId = 'finance' | 'hr' | 'sales' | 'marketing' | 'support' | 'operations' | 'rd' | 'legal';

export interface Pavilion {
  id: PavilionId;
  angleDeg: number;
  code: string;
  name: string;
  short: string;
  lead: string;
  color: string;
  pillar: 'CULTIVATE' | 'BLOOM' | 'NURTURE' | 'ROOTS';
  /** What this department produces in the WorkGraph (Factorio-style production engine). */
  produces: WorkKind;
}

export type WorkKind =
  | 'ledger'
  | 'talent'
  | 'lead'
  | 'campaign'
  | 'ticket'
  | 'sop'
  | 'code'
  | 'contract';

export const PAVILIONS: Pavilion[] = [
  { id: 'finance', angleDeg: 90, code: 'B2-06 // KEPLER', name: 'Pavillon Finance & Trésorerie', short: 'Finance', lead: 'VP Trésorerie', color: '#10b981', pillar: 'CULTIVATE', produces: 'ledger' },
  { id: 'hr', angleDeg: 45, code: 'B2-01 // TALENT', name: 'Académie RH & Gouvernance', short: 'Talent', lead: 'VP Talent', color: '#06b6d4', pillar: 'CULTIVATE', produces: 'talent' },
  { id: 'sales', angleDeg: 0, code: 'B2-04 // ORION', name: 'Pavillon Sales & Pipeline ICP', short: 'Sales', lead: 'VP Sales', color: '#f59e0b', pillar: 'BLOOM', produces: 'lead' },
  { id: 'marketing', angleDeg: 315, code: 'B2-05 // PULSE', name: 'Studio Croissance, Brand & Media', short: 'Growth', lead: 'VP Growth', color: '#ec4899', pillar: 'BLOOM', produces: 'campaign' },
  { id: 'support', angleDeg: 270, code: 'CX-08 // COPILOTE', name: 'Agora Succès Client & Support 24/7', short: 'Clients', lead: 'J1 Meta-Jerry', color: '#14b8a6', pillar: 'NURTURE', produces: 'ticket' },
  { id: 'operations', angleDeg: 225, code: 'B2-02 // DISPATCH', name: 'Tour Opérations en Loops & Supply', short: 'Ops', lead: 'VP Opérations', color: '#eab308', pillar: 'NURTURE', produces: 'sop' },
  { id: 'rd', angleDeg: 180, code: 'B2-07 // FORGE', name: 'La Forge Logicielle & Galerie des Portails', short: 'Forge', lead: 'VP Forge', color: '#3b82f6', pillar: 'ROOTS', produces: 'code' },
  { id: 'legal', angleDeg: 135, code: 'B2-08 // LEX ESCROW', name: "Cour d'Albâtre Juridique & SOC2", short: 'Legal', lead: 'VP Juridique', color: '#8b5cf6', pillar: 'ROOTS', produces: 'contract' },
];

export const PAVILION_BY_ID = Object.fromEntries(PAVILIONS.map((p) => [p.id, p])) as Record<PavilionId, Pavilion>;

/** Canonical palette of the Art Bible (§2). */
export const PALETTE = {
  limestone: '#E8DFC8',
  solarGold: '#C9A34E',
  emerald: '#168C7B',
  qanat: '#277D88',
  oak: '#B88B55',
  olive: '#708759',
  obsidian: '#25303B',
  glass: '#EAF5F4',
} as const;

/**
 * Production recipes: which inputs a department needs before it can ship its output.
 * This is the dependency graph that drones carry across the city (the Production engine).
 */
export const RECIPES: Record<WorkKind, { from: PavilionId; needs: WorkKind[]; label: string }> = {
  lead: { from: 'sales', needs: [], label: 'Lead qualifié ICP' },
  campaign: { from: 'marketing', needs: [], label: 'Campagne' },
  contract: { from: 'legal', needs: ['lead'], label: 'Contrat signé' },
  talent: { from: 'hr', needs: [], label: 'Agent recruté' },
  code: { from: 'rd', needs: ['contract'], label: 'Livraison logicielle' },
  sop: { from: 'operations', needs: ['code'], label: 'SOP déployée' },
  ticket: { from: 'support', needs: ['sop'], label: 'Client onboardé' },
  ledger: { from: 'finance', needs: ['ticket'], label: 'Facture rapprochée' },
};

export type VehicleKind = 'foot' | 'supercar' | 'glider' | 'evtol' | 'tram' | 'parachute';

export const VEHICLES: Record<Exclude<VehicleKind, 'foot' | 'parachute'>, { label: string; maxSpeed: number; color: string }> = {
  supercar: { label: 'Supercar solaire', maxSpeed: 34, color: '#1d232b' },
  glider: { label: 'Glisseur hydrofoil', maxSpeed: 16, color: '#f3ecdc' },
  evtol: { label: 'eVTOL panoramique', maxSpeed: 42, color: '#f7f3ea' },
  tram: { label: 'Tram solaire circulaire', maxSpeed: 12, color: '#ece4d0' },
};
