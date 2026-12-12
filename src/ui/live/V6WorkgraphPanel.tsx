import React from 'react';
import { usePoll } from '../../orchestrator/useGatewayData';

type Counter = Record<'capture' | 'ready' | 'running' | 'review' | 'done' | 'blocked', number>;
type Snapshot = { source: string; observed_at: string; fronts: Array<{ id: string; counts: Counter }> };
export const V6WorkgraphPanel: React.FC = () => {
  const [value, , failed] = usePoll<Snapshot>('/api/v6/workgraph', 8000);
  if (!value || failed || value.source !== 'supabase-v6' || !Number.isFinite(Date.parse(value.observed_at)) || Date.now() - Date.parse(value.observed_at) > 60000)
    return <p data-testid="v6-workgraph-unavailable">WorkGraph V6 : source indisponible ou non configurée. Aucune donnée simulée.</p>;
  return <section data-testid="v6-workgraph-projection" aria-label="WorkGraph V6">
    <h3>WorkGraph V6 · Supabase</h3>
    <p>Dernier relevé : {new Date(value.observed_at).toLocaleTimeString('fr-FR')} · actualisation automatique, lecture seule</p>
    <ul>{value.fronts.map(front => <li key={front.id}>{front.id} : {front.counts.done} validées, {front.counts.running} en cours, {front.counts.blocked} bloquées, {front.counts.capture + front.counts.ready + front.counts.review} ouvertes</li>)}</ul>
  </section>;
};
