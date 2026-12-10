// The SIMULÉ / LIVE badge (F-01, F-02): always on screen, so no fictional value ever passes for a real one.
import React from 'react';
import { useOrchestrator, waitingAgentsOf } from '../orchestrator/useOrchestrator';

export const SimTag: React.FC = () => {
  const source = useOrchestrator((s) => s.source);
  if (source !== 'simulated') return null;
  return (
    <span
      title="Valeur simulée : aucun orchestrateur réel n'est branché"
      style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 800, letterSpacing: 0.6, color: '#fbbf24', border: '1px solid #fbbf24', borderRadius: 4, padding: '0 4px' }}
    >
      SIMULÉ
    </span>
  );
};

export const SourceBadge: React.FC = () => {
  const { source, connection, detail, snapshot } = useOrchestrator();
  const simulated = source === 'simulated';
  const live = connection === 'live' && !simulated;
  const waiting = waitingAgentsOf(snapshot).length;
  const agents = snapshot?.agents.length ?? 0;
  const name = source === 'agentOffice' ? 'Agent Office' : 'Cubefarm';
  const color = simulated ? '#fbbf24' : live ? '#34d399' : connection === 'error' ? '#f87171' : '#94a3b8';
  const label = simulated
    ? 'SIMULÉ · aucune donnée réelle'
    : live
      ? `LIVE · ${name}${snapshot?.demo ? ' (démo)' : ''} · ${snapshot?.floors.length ?? 0} étages · ${agents} agents · ${waiting} en attente`
      : connection === 'error'
        ? `HORS LIGNE · ${detail ?? `${name} injoignable`}`
        : `CONNEXION · ${detail ?? name}`;
  return (
    <div
      data-testid="source-badge"
      data-source={source}
      data-connection={connection}
      style={{
        position: 'fixed',
        right: 12,
        bottom: 12,
        zIndex: 60,
        pointerEvents: 'none',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
        fontSize: 11,
        fontWeight: 800,
        letterSpacing: 0.5,
        color,
        background: 'rgba(2, 6, 23, 0.78)',
        border: `1px solid ${color}`,
        borderRadius: 8,
        padding: '5px 10px',
      }}
    >
      ● {label}
    </div>
  );
};
