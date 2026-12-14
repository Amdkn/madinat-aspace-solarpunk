// BD01 — A'Space Marketplace product sheets V1.0 (6 Dec 2026): 6 offers × 4 tiers × 8 capabilities × 8 domains.
// Transcribed whole from the Drive document "BD01 — Fiches Produit A'Space Marketplace": no offer, tier or
// capability is left out (scope is not reduced). The Souk (S2.2) and the landing (/offre, P5) read this file.

export type TierId = 'basic' | 'pro' | 'plus' | 'platform';

export interface Tier {
  id: TierId;
  name: string;
  monthly: string;
  yearly: string;
  forWhom: string;
}

export const TIERS: Tier[] = [
  { id: 'basic', name: 'Basic', monthly: '25 $', yearly: '300 $', forWhom: 'Solo, indépendant, premier pas' },
  { id: 'pro', name: 'Pro', monthly: '125 $', yearly: '1 500 $', forWhom: 'Petite entreprise qui veut déléguer l’exécution' },
  { id: 'plus', name: 'Plus / Souverain', monthly: '≈ 625 $', yearly: '≈ 7 500 $', forWhom: 'Entreprise qui veut ses 8 départements opérés' },
  { id: 'platform', name: 'Platform Creation', monthly: 'Sur devis', yearly: 'Sur devis', forWhom: 'Organisation qui veut sa propre plateforme / entreprise clé en main' },
];

export interface Capability {
  id: string;
  name: string;
  dept: string;
  offer: string;
  model: string;
}

export const CAPABILITIES: Capability[] = [
  { id: 'CAP-01', name: 'Product Design & IP Packaging', dept: 'DEPT-01 Product & IP', offer: 'MKT-05', model: 'Devis' },
  { id: 'CAP-02', name: 'Growth Campaign Factory', dept: 'DEPT-02 Growth & Distribution', offer: 'MKT-01', model: 'Abonnement' },
  { id: 'CAP-03', name: 'Agent & Talent Deployment', dept: 'DEPT-03 People & Talent', offer: 'MKT-03', model: 'Forfait' },
  { id: 'CAP-04', name: 'Trust & Compliance Setup', dept: 'DEPT-04 Legal & Trust', offer: 'MKT-01', model: 'Forfait' },
  { id: 'CAP-05', name: 'AI Infrastructure & Integration', dept: 'DEPT-05 Tech & Intelligence', offer: 'MKT-04', model: 'Usage' },
  { id: 'CAP-06', name: 'SOP & Automation Factory', dept: 'DEPT-06 Operations & Delivery', offer: 'MKT-02', model: 'Forfait' },
  { id: 'CAP-07', name: 'Business Finance Dashboard', dept: 'DEPT-07 Finance & Capital', offer: 'MKT-02', model: 'Abonnement' },
  { id: 'CAP-08', name: 'Sales & Partnerships', dept: 'DEPT-08 Sales & Partnerships', offer: 'MKT-06', model: 'Commission / devis' },
];

export const DOMAINS = ['LD01', 'LD02', 'LD03', 'LD04', 'LD05', 'LD06', 'LD07', 'LD08'] as const;

export interface Offer {
  id: string;
  name: string;
  promise: string;
  capabilities: string[];
  model: string;
  dream: string;
  tiers: Record<TierId, string>;
  excluded: string;
  color: string;
}

export const OFFERS: Offer[] = [
  {
    id: 'MKT-01',
    name: 'Commerce Marketplace',
    promise: 'Exécution livrée, prouvée, sans recruter',
    capabilities: ['CAP-02', 'CAP-04'],
    model: 'abonnement + forfaits',
    dream: 'Les tâches business standard (campagne, mise en conformité, setup) sont livrées avec preuve, sans embaucher.',
    tiers: {
      basic: 'Catalogue complet + 1 commande standard/mois, SLA 5 jours ouvrés.',
      pro: '5 commandes/mois, SLA 72 h, 1 campagne d’acquisition gérée.',
      plus: 'Jusqu’à 20 commandes/mois, SLA 24 h, campagnes multi-canal et dossier conformité complet.',
      platform: 'Votre propre place de marché de services en marque blanche.',
    },
    excluded: 'Travaux hors catalogue, budget publicitaire, avis d’avocat.',
    color: '#f59e0b',
  },
  {
    id: 'MKT-02',
    name: 'Enterprise Marketplace',
    promise: 'Votre entreprise en boîte (E-Myth)',
    capabilities: ['CAP-06', 'CAP-07'],
    model: 'forfait + abonnement',
    dream: 'Une entreprise qui tourne sans dépendre du fondateur : 10 couches de blueprint, SOP, finances visibles.',
    tiers: {
      basic: '1 blueprint modèle à cloner + tableau de bord financier en lecture.',
      pro: '1 blueprint personnalisé 10 couches + 5 SOP automatisées + dashboard finance (réconciliation Stripe).',
      plus: 'Parcours STG-01 → STG-04 accompagné, SOP sans plafond pratique, réplication (STG-07).',
      platform: 'Enterprise Factory externe — entreprise clé en main ; l’entreprise, ses actifs et son IP appartiennent au client dès la validation STG-04.',
    },
    excluded: 'Capital, immatriculation, garantie de revenu.',
    color: '#10b981',
  },
  {
    id: 'MKT-03',
    name: 'Agent & Capability Marketplace',
    promise: 'Une équipe d’agents qui travaille dès aujourd’hui',
    capabilities: ['CAP-03'],
    model: 'forfait',
    dream: 'Des rôles opérationnels tenus par des agents, supervisés, mesurés au coût par résultat vérifié (CPVO).',
    tiers: {
      basic: '1 agent exécutant pré-configuré (rôle B3).',
      pro: '3 agents exécutants + 1 agent manager (B2) avec revue qualité.',
      plus: '8 agents, un par département, onboarding, matrice de compétences, certification.',
      platform: 'Déploiement de votre propre catalogue d’agents et de rôles.',
    },
    excluded: 'Inférence au-delà du quota inclus (refacturée au coût), personnel humain salarié.',
    color: '#38bdf8',
  },
  {
    id: 'MKT-04',
    name: 'Infrastructure Marketplace',
    promise: 'L’infrastructure IA souveraine, sans DevOps',
    capabilities: ['CAP-05'],
    model: 'à l’usage',
    dream: 'Application, données, API et IA opérationnelles, sans verrouillage fournisseur (CORE-01).',
    tiers: {
      basic: 'Espace hébergé partagé + quota d’inférence inclus.',
      pro: 'Base de données dédiée + 3 intégrations (Workspace, Stripe, GitHub…).',
      plus: 'Infra souveraine avec modèles locaux et bascule multi-fournisseurs, intégrations sans plafond pratique.',
      platform: 'Infrastructure dédiée sur devis.',
    },
    excluded: 'Matériel, licences logicielles tierces.',
    color: '#a78bfa',
  },
  {
    id: 'MKT-05',
    name: 'Knowledge & IP Marketplace',
    promise: 'Votre savoir-faire devient un actif vendable',
    capabilities: ['CAP-01'],
    model: 'sur devis + licences',
    dream: 'Les méthodes, SOP et connaissances de l’entreprise packagées, licenciables, génératrices de royalties.',
    tiers: {
      basic: 'Bibliothèque de SOP et bases de connaissances en lecture.',
      pro: 'Licence de 10 SOP/KB + packaging d’1 offre (fiche, spec, manifeste de licence).',
      plus: 'Packaging IP complet (marque, catalogue, licences) + droit de revente.',
      platform: 'Vos actifs IP listés sur la place de marché avec royalties.',
    },
    excluded: 'Dépôt de brevet ou de marque (frais officiels), avis juridique.',
    color: '#f472b6',
  },
  {
    id: 'MKT-06',
    name: 'Capital & Partnership Network',
    promise: 'Les bons partenaires, le bon deal flow',
    capabilities: ['CAP-08'],
    model: 'commission / devis',
    dream: 'Des partenaires, fournisseurs et opportunités qualifiés, sans prospection à froid.',
    tiers: {
      basic: 'Annuaire des partenaires du réseau.',
      pro: '3 mises en relation qualifiées par trimestre.',
      plus: 'Pipeline de partenariats géré + deal flow sectoriel.',
      platform: 'Programme partenaires / syndication sur devis.',
    },
    excluded: 'Conseil en investissement réglementé, levée de fonds garantie. Toute activité de capital passe par des partenaires agréés.',
    color: '#fb923c',
  },
];

export const COMMON_RULES = [
  'Équation de valeur : (résultat rêvé × probabilité perçue) ÷ (délai × effort).',
  'Garantie « payé à la preuve » (CORE-03) : une livraison sans preuve vérifiable validée n’est pas facturée.',
  'Onboarding en heures, pas en semaines.',
  'Bonus permanent : tableau de bord Control Tower de son entreprise (lecture) dès Basic.',
  'Consommations variables (inférence, frais tiers, ad spend) refacturées au coût réel, affichées avant engagement.',
];

/** The offer the Madinat pavillon is sold as (P5): agents (MKT-03) + the company in a box (MKT-02). */
export const PAVILLON_OFFER = { offers: ['MKT-03', 'MKT-02'], name: 'Pavillon Madinat' } as const;
