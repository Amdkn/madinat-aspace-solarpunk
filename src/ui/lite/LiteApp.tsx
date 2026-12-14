// /lite (S4.4, F-43): Madinat on a phone, in 2D, without the 3D engine. The same orchestrator, the same commands,
// the same receipts: who waits for you (with the Gong), the floors, the CEO, the week. Loads in a fraction of the
// city's weight, for the metro, a weak connection or a quick check before sleep.
import React, { useMemo, useState } from 'react';
import { commands } from '../../orchestrator/commands';
import type { MadinatAgent, MadinatFloor } from '../../orchestrator/port';
import { useGuards, useScorecard } from '../../orchestrator/useGatewayData';
import { useOrchestrator, waitingAgentsOf } from '../../orchestrator/useOrchestrator';
import { useWorldStore } from '../../store/useWorldStore';
import { LiveTerminal } from '../live/LiveTerminal';
import { SourceBadge } from '../SourceBadge';

type Tab = 'attente' | 'etages' | 'ceo' | 'semaine';
const WAIT: Record<string, string> = {
  'pr-ready': 'PR prête à merger',
  'qa-needs-human': 'QA : ta décision',
  error: 'en erreur',
  'sign-in': 'connexion requise',
  'hire-request': 'embauche à valider',
  'needs-input': 'question pour toi',
};

export const LiteApp: React.FC = () => {
  const snap = useOrchestrator((s) => s.snapshot);
  const toast = useWorldStore((s) => s.toastMessage);
  const [tab, setTab] = useState<Tab>('attente');
  const waiting = waitingAgentsOf(snap);
  const live = snap && snap.source !== 'simulated';
  return (
    <div data-testid="lite" style={{ minHeight: '100vh', background: '#0b1220', color: '#f8fafc', fontFamily: 'system-ui, sans-serif', paddingBottom: 72 }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 5, background: '#0f172a', padding: '12px 14px', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontWeight: 900, letterSpacing: 0.5 }}>MADINAT · lite</div>
          <div style={{ fontSize: 11, color: '#94a3b8' }}>
            {live ? `${snap.agents.filter((a) => a.status === 'working').length} au travail · ${waiting.length} t’attendent` : 'aucun orchestrateur en direct'}
          </div>
        </div>
        <a href="/" style={{ fontSize: 12, color: '#fbbf24', fontWeight: 800, textDecoration: 'none' }}>
          Cité 3D →
        </a>
      </header>
      {toast && <div style={{ margin: 10, padding: 10, borderRadius: 10, background: '#1e293b', fontSize: 13 }}>{toast}</div>}
      <main style={{ padding: 12 }}>
        {!live && <div style={{ color: '#fbbf24', fontSize: 13 }}>SIMULÉ : branche Cubefarm ou Agent Office à la passerelle pour voir tes vrais agents.</div>}
        {live && tab === 'attente' && <Waiting agents={waiting} floors={snap.floors} />}
        {live && tab === 'etages' && <Floors floors={snap.floors} agents={snap.agents} />}
        {live && tab === 'ceo' && <Ceo />}
        {tab === 'semaine' && <Week />}
      </main>
      <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', background: '#0f172a', borderTop: '1px solid #1e293b' }}>
        {(
          [
            ['attente', `🙋 ${waiting.length}`],
            ['etages', '🏛 Étages'],
            ['ceo', '💬 CEO'],
            ['semaine', '🎯 Semaine'],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            data-testid={`lite-tab-${id}`}
            onClick={() => setTab(id)}
            style={{ padding: '14px 4px', background: 'transparent', border: 'none', color: tab === id ? '#fbbf24' : '#cbd5e1', fontWeight: 800, fontSize: 13 }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div style={{ position: 'fixed', bottom: 64, right: 0, transform: 'scale(0.8)', transformOrigin: 'bottom right' }}>
        <SourceBadge />
      </div>
    </div>
  );
};

const card: React.CSSProperties = { background: '#111a2e', border: '1px solid #1e293b', borderRadius: 12, padding: 12, marginBottom: 10 };
const btn = (bg: string, fg = '#0f172a'): React.CSSProperties => ({ padding: '10px 14px', borderRadius: 10, border: 'none', background: bg, color: fg, fontWeight: 800, fontSize: 14 });

const Waiting: React.FC<{ agents: MadinatAgent[]; floors: MadinatFloor[] }> = ({ agents, floors }) => {
  const [term, setTerm] = useState<string | null>(null);
  if (!agents.length) return <div style={{ ...card, color: '#4ade80' }} data-testid="lite-none">Personne ne t’attend. Tes agents avancent.</div>;
  return (
    <>
      {agents.map((a) => {
        const floor = floors.find((f) => f.floor === a.floor);
        const pr = a.prNumber && floor ? floor.pulls.find((p) => p.number === a.prNumber) : null;
        return (
          <div key={a.id} style={card} data-testid="lite-waiting">
            <div style={{ fontWeight: 800 }}>
              {a.name} · <span style={{ color: '#fbbf24' }}>{WAIT[a.waiting!.reason] ?? a.waiting!.reason}</span>
            </div>
            <div style={{ fontSize: 12.5, color: '#94a3b8', marginTop: 2 }}>
              étage {a.floor} · {a.repoId} · {a.task || '—'}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {a.waiting!.reason === 'pr-ready' && pr && floor && (
                <button
                  data-testid="lite-gong"
                  onClick={() => {
                    if (window.confirm(`Merger la PR #${pr.number} « ${pr.title} » ?`))
                      void commands.merge(floor.repoId, pr.number).then(() => useWorldStore.getState().pushToast(`🔔 Gong d’Or : PR #${pr.number} mergée`), () => {});
                  }}
                  style={btn('#fbbf24')}
                >
                  🔔 Gong : merger #{pr.number}
                </button>
              )}
              {a.terminal && (
                <button onClick={() => setTerm(term === a.id ? null : a.id)} style={btn('#1e293b', '#e2e8f0')}>
                  {term === a.id ? 'Fermer le terminal' : '🖥 Terminal'}
                </button>
              )}
            </div>
            {term === a.id && (
              <div style={{ marginTop: 10 }}>
                <LiveTerminal agentId={a.id} height={260} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

const Floors: React.FC<{ floors: MadinatFloor[]; agents: MadinatAgent[] }> = ({ floors, agents }) => {
  const [say, setSay] = useState<Record<number, string>>({});
  return (
    <>
      {floors.map((f) => {
        const here = agents.filter((a) => a.floor === f.floor);
        return (
          <div key={f.floor} style={card} data-testid="lite-floor">
            <div style={{ fontWeight: 800 }}>
              Étage {f.floor} · {f.repoId}
            </div>
            <div style={{ fontSize: 12.5, color: '#94a3b8' }}>
              {here.filter((a) => a.status === 'working').length}/{here.length} au travail · {f.openIssues} issues · {f.openPulls} PR
            </div>
            <div style={{ fontSize: 12.5, marginTop: 6 }}>
              {here.map((a) => (
                <div key={a.id}>
                  <b>{a.name}</b> <span style={{ color: '#94a3b8' }}>{a.status}</span> {a.task ? `· ${a.task}` : ''}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <input
                value={say[f.floor] ?? ''}
                onChange={(e) => setSay({ ...say, [f.floor]: e.target.value })}
                placeholder="Nouvelle demande (issue)…"
                style={{ flex: 1, padding: 10, borderRadius: 10, border: '1px solid #334155', background: '#0b1220', color: '#f8fafc', fontSize: 14 }}
              />
              <button
                onClick={() => {
                  const t = (say[f.floor] ?? '').trim();
                  if (!t) return;
                  void commands.createIssue(f.repoId, t.slice(0, 120), `Demandé depuis Madinat lite.\n\n${t}`).then(
                    (r) => {
                      useWorldStore.getState().pushToast(`📮 Issue #${r.number} créée sur ${f.repoId}`);
                      setSay({ ...say, [f.floor]: '' });
                    },
                    () => {},
                  );
                }}
                style={btn('#14b8a6')}
              >
                📮
              </button>
            </div>
          </div>
        );
      })}
    </>
  );
};

const Ceo: React.FC = () => {
  const messages = useOrchestrator((s) => s.snapshot?.messages ?? []);
  const [text, setText] = useState('');
  const recent = useMemo(() => messages.slice(-30), [messages]);
  return (
    <div>
      <div style={{ ...card, maxHeight: '55vh', overflowY: 'auto' }}>
        {recent.length === 0 && <div style={{ color: '#94a3b8' }}>Aucun message.</div>}
        {recent.map((m) => (
          <div key={m.id} style={{ marginBottom: 8 }}>
            <b style={{ color: m.from === 'ceo' ? '#fbbf24' : '#93c5fd' }}>{m.from === 'ceo' ? 'CEO' : m.from === 'manager' ? 'Toi' : 'Bureau'}</b> {m.text}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire au CEO…" style={{ flex: 1, padding: 12, borderRadius: 10, border: '1px solid #334155', background: '#0b1220', color: '#f8fafc', fontSize: 15 }} />
        <button
          onClick={() => {
            const t = text.trim();
            if (t) void commands.messageCeo(t).then(() => setText(''), () => {});
          }}
          style={btn('#fbbf24')}
        >
          Envoyer
        </button>
      </div>
    </div>
  );
};

const Week: React.FC = () => {
  const [score] = useScorecard();
  const [guards] = useGuards();
  if (!score) return <div style={card}>Passerelle injoignable : pas de scorecard.</div>;
  const w = score.week;
  return (
    <div style={card} data-testid="lite-week">
      <div style={{ fontWeight: 900, fontSize: 18 }}>
        {w.label} · {w.execution ?? '—'} %
      </div>
      <div style={{ fontSize: 13, color: '#94a3b8' }}>
        du {w.from} au {w.to} · {w.tactics.done}/{w.tactics.planned} tactiques
      </div>
      <div style={{ fontSize: 14, marginTop: 8, lineHeight: 1.7 }}>
        🔔 {w.merges} merges · 📬 {w.prsOpened} PR · ✅ {w.qaPassed} QA · 💸 ${w.costUsd}
        <br />
        🧾 {w.receipts} reçus R10 ({w.held} retenus)
      </div>
      {guards && <div style={{ marginTop: 8, fontWeight: 800, color: guards.hold ? '#fbbf24' : '#4ade80' }}>{guards.hold ? `⏸ ${guards.hold}` : '▶ Dispatch ouvert'}</div>}
    </div>
  );
};

export default LiteApp;
