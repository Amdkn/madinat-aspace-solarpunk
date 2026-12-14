// The pavilion's floor console, built the way Cubefarm's own panels are (leonvanzyl/cubefarm, MIT: TerminalView,
// KanbanView, the workers list). Everything shown is real: the floor's agents from the orchestrator, each agent's
// terminal lines, its live Claude Code terminal (xterm on the gateway's /cf/ws/term), and the floor's issues and PRs.
// It replaces the earlier deck, whose cards, terminal lines and metrics were invented. Without a live orchestrator
// it says so and shows how to connect one, instead of filling the screen.
import React, { useEffect, useMemo, useState } from 'react';
import type { SolarDepartment } from '../data/madinatOntology';
import { useAgentLogs, watchFloor } from '../orchestrator/agentLogs';
import { commands } from '../orchestrator/commands';
import { floorForDept, useOrchestrator } from '../orchestrator/useOrchestrator';
import type { MadinatAgent } from '../orchestrator/port';
import { boardColumns } from '../world/screens/cubefarmScreens';
import { LiveTerminal } from './live/LiveTerminal';

interface DepartmentCommandDeckProps {
  dept: SolarDepartment;
  enteredDepartmentId: string | null;
  resolvedNeedsIds: string[];
  onClose: () => void;
  onResolveNeed: (id: string) => void;
  onToggleInterior: () => void;
  /** Kept for the caller's signature; the floor console does not use them. */
  onOpenDesktop?: () => void;
  onEnterPortal?: (portalId: string | null) => void;
  onNotify?: (msg: string) => void;
}

const STATUS: Record<string, { label: string; color: string }> = {
  idle: { label: 'libre', color: '#94a3b8' },
  preparing: { label: 'prépare', color: '#fbbf24' },
  working: { label: 'travaille', color: '#4ade80' },
  done: { label: 'terminé', color: '#a78bfa' },
  error: { label: 'a besoin d’aide', color: '#f87171' },
  stopped: { label: 'arrêté', color: '#64748b' },
};

const COLS = [
  { key: 'backlog', title: '📋 Backlog', chip: '#ffd166' },
  { key: 'progress', title: '🔨 En cours', chip: '#4cc9f0' },
  { key: 'qa', title: '🔍 En QA', chip: '#ff9f68' },
  { key: 'ready', title: '✅ Prêt à merger', chip: '#80ed99' },
  { key: 'merged', title: '🎉 Mergé', chip: '#c77dff' },
] as const;

const panel: React.CSSProperties = { background: '#1b1b29', border: '1px solid #2f3046', borderRadius: 10, padding: 10, minHeight: 0, overflow: 'auto' };
const mono = '"JetBrains Mono", Consolas, monospace';

function lastLine(agentId: string): string {
  const lines = useAgentLogs.getState().logs[agentId] ?? [];
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].text.trim()) return lines[i].text;
  return '';
}

export const DepartmentCommandDeck: React.FC<DepartmentCommandDeckProps> = ({ dept, enteredDepartmentId, onClose, onToggleInterior }) => {
  const snapshot = useOrchestrator((s) => s.snapshot);
  const connection = useOrchestrator((s) => s.connection);
  useAgentLogs((s) => s.logs); // re-render on new terminal lines
  const live = !!snapshot && snapshot.source !== 'simulated';
  const floorNo = floorForDept(dept);
  const floor = live ? snapshot!.floors.find((f) => f.floor === floorNo) : undefined;
  const agents: MadinatAgent[] = useMemo(() => (live ? snapshot!.agents.filter((a) => a.floor === floorNo) : []), [live, snapshot, floorNo]);
  const [selected, setSelected] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [sending, setSending] = useState(false);
  const current = agents.find((a) => a.id === selected) ?? agents.find((a) => a.status === 'working') ?? agents[0];
  // The gateway's PTY relay may be down while the orchestrator is live: then the terminal falls back to the log stream.
  const [ptyState, setPtyState] = useState<'connecting' | 'live' | 'idle' | 'closed'>('connecting');
  useEffect(() => setPtyState('connecting'), [current?.id]);
  const cols = floor ? boardColumns(floor, agents) : null;
  useEffect(() => {
    if (live) watchFloor(floorNo);
  }, [live, floorNo]);
  const inside = enteredDepartmentId === dept.id;

  const send = async () => {
    if (!current || !msg.trim()) return;
    setSending(true);
    try {
      await commands.messageAgent(current.id, msg.trim());
      setMsg('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(2,6,23,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(6px)' }} onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: 1240, maxWidth: '96vw', height: '86vh', display: 'flex', flexDirection: 'column', gap: 10, background: '#12121d', border: `1px solid ${dept.color}`, borderRadius: 14, padding: 14, color: '#e8e8f2', fontFamily: 'system-ui, sans-serif' }}
      >
        <header style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: dept.color }} />
          <strong style={{ fontSize: 18 }}>{dept.name}</strong>
          <span style={{ color: '#9a9ab8', fontFamily: mono, fontSize: 13 }}>
            {floor ? `${floor.repoId} · étage ${floor.floor} · ${agents.length} agents · ${floor.openIssues} issues · ${floor.openPulls} PR` : `étage ${floorNo}`}
          </span>
          <span style={{ marginLeft: 'auto', fontFamily: mono, fontSize: 12, color: live ? '#4ade80' : '#fbbf24' }}>{live ? `● LIVE ${snapshot!.source}${snapshot!.demo ? ' (démo)' : ''}` : `○ ${connection}`}</span>
          <button onClick={onToggleInterior} style={btn}>{inside ? 'Sortir du pavillon' : 'Entrer dans le pavillon'}</button>
          <button onClick={onClose} style={btn} aria-label="Fermer">✕</button>
        </header>

        {!live ? (
          <div style={{ ...panel, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>Aucun agent réel n’est branché sur ce pavillon.</div>
            <div style={{ color: '#b8b8dd', maxWidth: 640 }}>
              Ce panneau montre les vrais agents de l’étage, leur terminal Claude Code et leur tableau. Lancez un bureau Cubefarm et la passerelle, puis ouvrez la cité avec :
            </div>
            <code style={{ fontFamily: mono, color: '#8be9fd' }}>npx cubefarm · npm run gateway · ?orchestrator=cubefarm</code>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '300px minmax(0,1fr) 360px', gap: 10, minHeight: 0 }}>
            <section style={panel}>
              <h4 style={h4}>Agents de l’étage</h4>
              {agents.map((a) => {
                const s = STATUS[a.status] ?? { label: a.status, color: '#94a3b8' };
                return (
                  <button key={a.id} onClick={() => setSelected(a.id)} style={{ ...row, borderColor: a.id === current?.id ? dept.color : '#2f3046' }}>
                    <span style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <strong>{a.name}</strong>
                      <span style={{ color: s.color, fontSize: 12 }}>● {s.label}</span>
                    </span>
                    <span style={{ fontSize: 12, color: '#b8b8dd' }}>{a.task}</span>
                    <span style={{ fontSize: 11, color: '#8d8da8', fontFamily: mono, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lastLine(a.id) || '—'}</span>
                    {a.waiting && <span style={{ fontSize: 11, color: '#f87171' }}>⚑ attend : {a.waiting.reason}</span>}
                  </button>
                );
              })}
              {!agents.length && <p style={{ color: '#8d8da8' }}>Aucun agent sur cet étage.</p>}
            </section>

            <section style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {current ? (
                <>
                  <h4 style={h4}>
                    Terminal de {current.name} <span style={{ color: '#8d8da8', fontWeight: 400 }}>· {current.cli || 'claude'}{current.model ? ` · ${current.model}` : ''} · ${current.costUsd.toFixed(2)}</span>
                  </h4>
                  {current.terminal && ptyState !== 'closed' ? (
                  <LiveTerminal key={current.id} agentId={current.id} height={420} onState={setPtyState} />
                ) : (
                  <>
                    {current.terminal && <div style={{ fontSize: 11, color: '#ffb86b', marginBottom: 6 }}>Relais PTY injoignable (npm run gateway) — flux du journal à la place.</div>}
                    <TerminalLines agentId={current.id} />
                  </>
                )}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send();
                    }}
                    style={{ display: 'flex', gap: 6 }}
                  >
                    <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={`Message à ${current.name}…`} style={input} />
                    <button disabled={sending || !msg.trim()} style={btn}>
                      Envoyer
                    </button>
                  </form>
                </>
              ) : (
                <p style={{ color: '#8d8da8' }}>Choisissez un agent.</p>
              )}
            </section>

            <section style={panel}>
              <h4 style={h4}>Tableau de l’étage</h4>
              {cols &&
                COLS.map((c) => (
                  <div key={c.key} style={{ marginBottom: 10 }}>
                    <div style={{ background: c.chip, color: '#2b2d42', borderRadius: 8, padding: '3px 8px', fontWeight: 600, fontSize: 13 }}>
                      {c.title} · {cols[c.key].length}
                    </div>
                    {cols[c.key].slice(0, 6).map((card) => (
                      <div key={card.ref} style={{ fontSize: 12, padding: '4px 6px', borderBottom: '1px solid #2f3046' }}>
                        <span style={{ fontFamily: mono, color: '#8be9fd' }}>{card.ref}</span> {card.title}
                        {card.who && <span style={{ color: '#8d8da8' }}> · 👤 {card.who}</span>}
                      </div>
                    ))}
                    {cols[c.key].length > 6 && <div style={{ fontSize: 11, color: '#8d8da8', padding: '2px 6px' }}>+ {cols[c.key].length - 6} de plus</div>}
                  </div>
                ))}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

/** When the orchestrator does not stream a PTY for this agent: its terminal lines, Cubefarm's colours. */
const TerminalLines: React.FC<{ agentId: string }> = ({ agentId }) => {
  const lines = useAgentLogs((s) => s.logs[agentId]) ?? [];
  const box = React.useRef<HTMLDivElement>(null);
  const stick = React.useRef(true); // follow the newest line unless the reader scrolled up, as a terminal does
  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lines.length, lines[lines.length - 1]?.id]);
  const color: Record<string, string> = { tool: '#8be9fd', result: '#8d8da8', system: '#bd93f9', error: '#ff6b6b', manager: '#ffb86c', done: '#50fa7b', thinking: '#f1fa8c' };
  return (
    <div
      ref={box}
      onScroll={(e) => {
        const el = e.currentTarget;
        stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
      }}
      style={{ flex: 1, background: '#1b1b29', fontFamily: mono, fontSize: 12, overflow: 'auto', padding: 8, borderRadius: 6 }}
    >
      {lines.slice(-200).map((l) => (
        <div key={l.id} style={{ color: color[l.kind] ?? '#e8e8f2', whiteSpace: 'pre-wrap' }}>
          {l.text}
        </div>
      ))}
      {!lines.length && <div style={{ color: '#8d8da8' }}>(en attente des lignes du terminal…)</div>}
    </div>
  );
};

const btn: React.CSSProperties = { background: '#2a2a3d', color: '#e8e8f2', border: '1px solid #3d3f5c', borderRadius: 8, padding: '6px 12px', cursor: 'pointer' };
const row: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 3, width: '100%', textAlign: 'left', background: '#222235', color: '#e8e8f2', border: '1px solid #2f3046', borderRadius: 8, padding: 8, marginBottom: 6, cursor: 'pointer' };
const h4: React.CSSProperties = { margin: '0 0 8px', fontSize: 14 };
const input: React.CSSProperties = { flex: 1, background: '#0f0f18', color: '#e8e8f2', border: '1px solid #3d3f5c', borderRadius: 8, padding: '6px 10px' };
