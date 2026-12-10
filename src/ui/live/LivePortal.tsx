// The portal painting, live (P3, F-30..F-32). When an orchestrator is plugged in, stepping into a painting puts you
// in front of the floor's real app (its Cubefarm preview, a dev server with hot reload; the frame also reloads on
// each merge), with the project's agent beside it: talk to them (voice or text) and, on [Échap], a pause menu shows
// what they last printed in their real terminal.
import React, { useEffect, useMemo, useState } from 'react';
import { CommandError, commands, previewSrc } from '../../orchestrator/commands';
import type { MadinatFloor } from '../../orchestrator/port';
import { useOrchestrator } from '../../orchestrator/useOrchestrator';
import { useWorldStore } from '../../store/useWorldStore';
import { LiveTerminal } from './LiveTerminal';
import { useDictation } from './LivePhone';

/** Which floor a painting shows: the n-th painting opens the n-th floor (wrapping), unless the founder picks one. */
export function useLivePortal(portalIndex: number) {
  const snap = useOrchestrator((s) => s.snapshot);
  const live = !!snap && snap.source !== 'simulated';
  const floors = useMemo(() => (snap?.floors ?? []).slice().sort((a, b) => a.floor - b.floor), [snap]);
  const [pick, setPick] = useState<number | null>(null);
  const floor: MadinatFloor | null = floors.length ? (floors.find((f) => f.floor === pick) ?? floors[portalIndex % floors.length]) : null;
  const agents = useMemo(() => (snap?.agents ?? []).filter((a) => a.role === 'agent' && floor && a.floor === floor.floor), [snap, floor]);
  const [agentPick, setAgentPick] = useState<string | null>(null);
  // The project's agent: the one picked, else whoever works, else the first desk.
  const agent = agents.find((a) => a.id === agentPick) ?? agents.find((a) => a.status === 'working') ?? agents[0] ?? null;
  const merges = floor ? floor.pulls.filter((p) => p.state === 'MERGED').length : 0;
  return { live, floors, floor, setPick, agents, agent, setAgentPick, merges };
}

export type LivePortalState = ReturnType<typeof useLivePortal>;

/** The app inside the frame; `merges` in the key reloads it when a PR lands. */
export const LiveAppFrame: React.FC<{ lp: LivePortalState; width: number; height: number }> = ({ lp, width, height }) => {
  const { floor, merges } = lp;
  if (!floor) return null;
  const running = floor.preview?.status === 'running';
  return running ? (
    <iframe
      key={`${floor.repoId}-${merges}`}
      data-testid="portal-app"
      title={`app ${floor.repoId}`}
      src={previewSrc(floor.preview!.port)}
      style={{ width, height, border: 0, background: '#fff', borderRadius: 6 }}
    />
  ) : (
    <div style={{ width, height, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, background: '#0f172a', color: '#e2e8f0', borderRadius: 6, fontFamily: 'system-ui' }}>
      <div style={{ fontSize: 34, fontWeight: 800 }}>{floor.repoId}</div>
      <div style={{ fontSize: 22, color: '#94a3b8' }}>L’app n’est pas lancée{floor.preview?.status && floor.preview.status !== 'stopped' ? ` (${floor.preview.status})` : ''}</div>
      <button
        data-testid="portal-start"
        onClick={() => void commands.startPreview(floor.repoId).catch(() => {})}
        style={{ fontSize: 24, padding: '14px 26px', borderRadius: 12, border: 0, background: '#14b8a6', color: '#0f172a', fontWeight: 800, cursor: 'pointer' }}
      >
        ▶ Lancer l’app
      </button>
    </div>
  );
};

/** The side panel: floor, agent, voice/text to the agent. */
export const LivePortalPanel: React.FC<{ lp: LivePortalState; accent: string }> = ({ lp, accent }) => {
  const { floors, floor, setPick, agents, agent, setAgentPick } = lp;
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const dictation = useDictation((t) => setText(t));
  if (!floor) return null;
  const send = async () => {
    const t = text.trim();
    if (!t || !agent) return;
    try {
      if (agent.status === 'working') {
        await commands.messageAgent(agent.id, t);
        useWorldStore.getState().pushToast(`🎙 Envoyé à ${agent.name} (${floor.repoId})`);
      } else {
        // No running session to continue (Cubefarm answers 409): the words become the agent's next issue.
        const r = await commands.createIssue(floor.repoId, t.slice(0, 120), `Demandé à la voix depuis le portail de Madinat, devant l'app.\n\n${t}`, agent.id);
        useWorldStore.getState().pushToast(`🎙 ${agent.name} n’avait pas de session : issue #${r.number} créée et assignée`);
      }
      setSent(t);
      setText('');
    } catch (e) {
      if (!(e instanceof CommandError)) useWorldStore.getState().pushToast(`✗ ${String(e)}`);
    }
  };
  return (
    <div data-testid="portal-panel" style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12.5 }}>
      <div style={{ color: '#4ade80', fontWeight: 800, fontSize: 11 }}>LIVE · l’app réelle de l’étage {floor.floor}</div>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        Étage
        <select value={floor.floor} onChange={(e) => setPick(Number(e.target.value))} style={sel}>
          {floors.map((f) => (
            <option key={f.floor} value={f.floor}>
              {f.floor} · {f.repoId}
            </option>
          ))}
        </select>
      </label>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        Agent du projet
        <select data-testid="portal-agent" value={agent?.id ?? ''} onChange={(e) => setAgentPick(e.target.value)} style={sel}>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {a.status}
            </option>
          ))}
        </select>
      </label>
      <textarea
        data-testid="portal-say"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.currentTarget.blur();
            return;
          }
          e.stopPropagation();
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            void send();
          }
        }}
        placeholder={agent ? `Dis à ${agent.name} ce qu’il faut changer dans l’app…` : 'Aucun agent sur cet étage'}
        rows={3}
        style={{ background: '#0b1220', color: '#f8fafc', border: `1px solid ${accent}`, borderRadius: 8, padding: 8, resize: 'none' }}
      />
      <div style={{ display: 'flex', gap: 6 }}>
        <button onClick={dictation.listening ? dictation.stop : dictation.start} style={{ ...btn, background: dictation.listening ? '#ef4444' : 'rgba(245,158,11,0.18)', borderColor: '#fbbf24' }}>
          🎙 {dictation.listening ? 'J’écoute…' : 'Parler'}
        </button>
        <button data-testid="portal-send" disabled={!agent || !text.trim()} onClick={() => void send()} style={{ ...btn, background: accent, color: '#0f172a' }}>
          Envoyer à {agent?.name ?? '—'}
        </button>
      </div>
      {sent && <div style={{ color: '#94a3b8' }}>Dernier message : « {sent} » · [Échap] pour voir sa réponse</div>}
    </div>
  );
};

/** [Échap] in a live portal: pause, with the agent's latest terminal output. */
export const LivePortalMenu: React.FC<{ lp: LivePortalState; onResume: () => void; onLeave: () => void }> = ({ lp, onResume, onLeave }) => {
  const { agent, floor } = lp;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') onResume();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onResume]);
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 40, background: 'rgba(2,6,23,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div data-testid="portal-menu" style={{ width: 760, maxWidth: '94vw', background: '#0b1220', border: '1px solid #38bdf8', borderRadius: 16, padding: 18, color: '#f8fafc' }}>
        <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 800 }}>PAUSE · {floor?.repoId}</div>
        <div style={{ fontSize: 18, fontWeight: 800, marginTop: 2 }}>{agent ? `Dernière réponse de ${agent.name}` : 'Aucun agent sur cet étage'}</div>
        {agent && (
          <>
            <div style={{ fontSize: 12, color: '#94a3b8', margin: '4px 0 8px' }}>
              {agent.status} · {agent.task || 'sans tâche'} {agent.prNumber ? `· PR #${agent.prNumber}` : ''}
            </div>
            <LiveTerminal agentId={agent.id} height={260} readOnly />
          </>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button data-testid="portal-resume" onClick={onResume} style={{ ...btn, background: '#38bdf8', color: '#0f172a' }}>
            ▶ Reprendre [Entrée]
          </button>
          <button data-testid="portal-leave" onClick={onLeave} style={btn}>
            ← Quitter le portail
          </button>
        </div>
      </div>
    </div>
  );
};

const sel: React.CSSProperties = { flex: 1, background: '#0b1220', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: 4 };
const btn: React.CSSProperties = { padding: '7px 12px', borderRadius: 9, fontWeight: 800, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#f8fafc' };
