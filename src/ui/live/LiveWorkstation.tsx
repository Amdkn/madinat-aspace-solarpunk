// [E] at a pupitre on a live orchestrator: the agent's real terminal, full size (S1.1). The CEO's screen opens the
// phone thread instead (the CEO works through messages).
import React from 'react';
import type { MadinatAgent } from '../../orchestrator/port';
import { useWorldStore } from '../../store/useWorldStore';
import { LiveTerminal } from './LiveTerminal';

export const LiveWorkstation: React.FC<{ agent: MadinatAgent; deptId: string | null }> = ({ agent, deptId }) => {
  const inspectWorkstation = useWorldStore((s) => s.inspectWorkstation);
  const openDepartment = useWorldStore((s) => s.openDepartment);
  return (
    <div
      onClick={() => inspectWorkstation(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 62, background: 'rgba(2,6,23,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(6px)' }}
    >
      <div
        data-testid="live-workstation"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 900, maxWidth: '95vw', background: '#0b1120', border: '2px solid #14b8a6', borderRadius: 18, padding: 18, boxShadow: '0 25px 60px rgba(0,0,0,0.72)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: '#5eead4', letterSpacing: 1 }}>
              PUPITRE · {agent.cli || 'agent'} {agent.model ? `· ${agent.model}` : ''} {agent.cloud ? '· ☁ cloud' : ''}
            </div>
            <div style={{ fontSize: 19, fontWeight: 800, color: '#f8fafc' }}>{agent.name}</div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>{agent.task}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {deptId && (
              <button onClick={() => openDepartment(deptId)} style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 12px', fontWeight: 700, cursor: 'pointer' }}>
                📊 Command deck
              </button>
            )}
            <button onClick={() => inspectWorkstation(null)} style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 12px', fontWeight: 700, cursor: 'pointer' }}>
              ✕ Fermer
            </button>
          </div>
        </div>
        {agent.terminal ? (
          <LiveTerminal agentId={agent.id} height={440} />
        ) : (
          <div style={{ color: '#94a3b8', fontSize: 12.5, padding: 20 }}>Cet agent tourne sans terminal (runtime SDK).</div>
        )}
        <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 8 }}>Clique dans le terminal pour taper : tes touches vont au vrai CLI de l’agent. Clique dehors pour revenir à la ville.</div>
      </div>
    </div>
  );
};
