import React from 'react';
import { usePoll } from '../../orchestrator/useGatewayData';

type Counter = Record<'capture' | 'ready' | 'running' | 'review' | 'done' | 'blocked', number>;
type Snapshot = { source: string; observed_at: string; fronts: Array<{ id: string; counts: Counter }> };
export const V6WorkgraphPanel: React.FC = () => {
  const [value, bump, failed] = usePoll<Snapshot>('/api/v6/workgraph', 8000);
  const refresh = React.useRef(bump);
  refresh.current = bump;
  const [streamConnected, setStreamConnected] = React.useState(false);
  const [lastSignal, setLastSignal] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource('/api/v6/events');
    let last: bigint | null = null;
    const connected = () => setStreamConnected(true);
    const disconnected = () => setStreamConnected(false);
    const changed = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as {sequence?: string};
        if (!data.sequence || !/^[1-9][0-9]{0,18}$/.test(data.sequence)) return;
        const next = BigInt(data.sequence);
        if (last !== null && next <= last) return;
        last = next;
        setLastSignal(data.sequence);
        refresh.current();
      } catch { /* Invalid external messages do not alter the rendered state. */ }
    };
    source.addEventListener('subscription', connected);
    source.addEventListener('workgraph_changed', changed as EventListener);
    source.addEventListener('error', disconnected);
    return () => source.close();
  }, []);
  if (!value || failed || value.source !== 'supabase-v6' || !Number.isFinite(Date.parse(value.observed_at)) || Date.now() - Date.parse(value.observed_at) > 60000)
    return <p data-testid="v6-workgraph-unavailable">WorkGraph V6 : source indisponible ou non configurée. Aucune donnée simulée.</p>;
  return <section data-testid="v6-workgraph-projection" aria-label="WorkGraph V6">
    <h3>WorkGraph V6 · Supabase</h3>
    <p>Dernier relevé : {new Date(value.observed_at).toLocaleTimeString('fr-FR')} · {streamConnected ? 'Supabase Realtime connecté' : 'actualisation périodique (secours)'} · lecture seule</p>
    {lastSignal && <p data-testid="v6-workgraph-signal">Dernier signal Realtime reçu : {lastSignal}</p>}
    <ul>{value.fronts.map(front => <li key={front.id}>{front.id} : {front.counts.done} validées, {front.counts.running} en cours, {front.counts.blocked} bloquées, {front.counts.capture + front.counts.ready + front.counts.review} ouvertes</li>)}</ul>
  </section>;
};
