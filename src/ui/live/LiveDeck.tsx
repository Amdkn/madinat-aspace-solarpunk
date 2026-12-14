// A pavillon's command deck on a live orchestrator (P1): the floor's real pupitres and terminals (S1.1), its Kanban
// wall of GitHub issues and PRs where a post-it dropped on a pupitre assigns it (S1.2), the Escrow seal as the QA
// verdict and the Golden Gong as the real merge (S1.3), and the preview monitor with its PR theatre (S1.4).
import React, { useMemo, useState } from 'react';
import { solarpunkAudio } from '../../audio/solarpunkAudio';
import type { SolarDepartment } from '../../data/madinatOntology';
import { commands, previewSrc } from '../../orchestrator/commands';
import type { MadinatAgent, MadinatFloor, MadinatPull } from '../../orchestrator/port';
import { floorForDept, useOrchestrator } from '../../orchestrator/useOrchestrator';
import { useWorldStore } from '../../store/useWorldStore';
import { LiveTerminal } from './LiveTerminal';

const col: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 };
const title: React.CSSProperties = { fontSize: 11, fontWeight: 800, color: '#fbbf24', letterSpacing: 1 };
const btn = (bg: string, fg = '#0f172a'): React.CSSProperties => ({ background: bg, color: fg, border: 'none', borderRadius: 8, padding: '6px 10px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' });
const QA_LOOK: Record<string, { label: string; color: string }> = {
  queued: { label: 'QA en file', color: '#94a3b8' },
  testing: { label: 'QA en cours', color: '#38bdf8' },
  passed: { label: 'ESCROW SCELLÉ · QA OK', color: '#34d399' },
  failed: { label: 'QA ÉCHOUÉE', color: '#f87171' },
  fixing: { label: 'Correction en cours', color: '#fbbf24' },
  'needs-human': { label: 'DÉCISION HUMAINE', color: '#f59e0b' },
};

function statusColor(a: MadinatAgent) {
  if (a.waiting) return '#f59e0b';
  if (a.status === 'working' || a.status === 'preparing') return '#38bdf8';
  if (a.status === 'error') return '#f87171';
  return '#34d399';
}

export const LiveDeck: React.FC<{ dept: SolarDepartment }> = ({ dept }) => {
  const snap = useOrchestrator((s) => s.snapshot);
  const pushToast = useWorldStore((s) => s.pushToast);
  const floorNo = floorForDept(dept);
  const floor: MadinatFloor | undefined = snap?.floors.find((f) => f.floor === floorNo);
  const agents = useMemo(() => (snap?.agents ?? []).filter((a) => a.floor === floorNo), [snap, floorNo]);
  const [selected, setSelected] = useState<string | null>(null);
  const [dragIssue, setDragIssue] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [newPostIt, setNewPostIt] = useState('');
  const [previewPr, setPreviewPr] = useState<number | null>(null);
  const sel = agents.find((a) => a.id === selected) ?? agents.find((a) => a.status === 'working') ?? agents[0] ?? null;

  if (!floor) {
    return (
      <div style={{ padding: 28, color: '#cbd5e1', fontSize: 14 }} data-testid="live-deck-empty">
        Aucun étage n°{floorNo} chez l’orchestrateur : ce pavillon n’a pas encore de dépôt. Ajoute un étage chez l’orchestrateur pour l’ouvrir.
      </div>
    );
  }

  const inProgress = new Set(agents.map((a) => a.issueNumber).filter((n): n is number => n != null));
  const covered = new Set(floor.pulls.filter((p) => p.state === 'OPEN').flatMap((p) => p.closesIssues));
  const todo = floor.issues.filter((i) => !inProgress.has(i.number) && !covered.has(i.number));
  const working = agents.filter((a) => a.issueNumber != null && (a.status === 'working' || a.status === 'preparing'));
  const open = floor.pulls.filter((p) => p.state === 'OPEN');
  const merged = floor.pulls.filter((p) => p.state === 'MERGED').sort((a, b) => b.number - a.number).slice(0, 6);

  const assign = async (agent: MadinatAgent, issue: number) => {
    try {
      await commands.assign(agent.id, issue);
      solarpunkAudio.playChime(true);
      pushToast(`Post-it #${issue} posé sur le pupitre de ${agent.name}`);
    } catch {
      /* toast already shown */
    }
  };

  const gong = async (p: MadinatPull) => {
    if (!window.confirm(`Frapper le Gong d’Or : merger la PR #${p.number} « ${p.title} » dans ${floor.repoId} ?`)) return;
    try {
      await commands.merge(floor.repoId, p.number);
      solarpunkAudio.playGoldenGong();
      useWorldStore.getState().ringMergeGong();
      pushToast(`🔔 Gong d’Or : PR #${p.number} mergée dans ${floor.repoId}`);
    } catch {
      /* toast already shown */
    }
  };

  const previewing = previewPr == null ? floor.preview : null;

  return (
    <div data-testid="live-deck" style={{ display: 'grid', gridTemplateColumns: '1.05fr 1.35fr 1fr', gap: 16, padding: 20, overflowY: 'auto', flex: 1 }}>
      {/* 1 · Pupitres & terminal */}
      <div style={col}>
        <div style={title}>1 · PUPITRES RÉELS · étage {floor.floor} · {floor.repoId}</div>
        {agents.length === 0 && <div style={{ color: '#94a3b8', fontSize: 12 }}>Aucun agent sur cet étage. Embauche au lobby (téléphone [P]).</div>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {agents.map((a) => (
            <div
              key={a.id}
              data-testid="pupitre"
              onClick={() => setSelected(a.id)}
              onDragOver={(e) => {
                if (dragIssue != null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                const n = Number(e.dataTransfer.getData('text/issue'));
                setDragIssue(null);
                if (n) void assign(a, n);
              }}
              style={{
                padding: '8px 10px',
                borderRadius: 10,
                cursor: 'pointer',
                background: sel?.id === a.id ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.04)',
                border: `1px ${dragIssue != null ? 'dashed' : 'solid'} ${sel?.id === a.id ? dept.color : statusColor(a)}`,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>
                  {a.name}
                  {a.cloud ? ' ☁' : ''}
                </strong>
                <span style={{ fontSize: 10.5, fontWeight: 800, color: statusColor(a) }}>{a.waiting ? a.waiting.reason.toUpperCase() : a.status.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.task}</div>
            </div>
          ))}
        </div>
        {sel && (
          <>
            {sel.terminal ? (
              <LiveTerminal key={sel.id} agentId={sel.id} height={230} />
            ) : (
              <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{sel.name} tourne sans terminal (runtime SDK) : ses lignes passent par le journal de l’orchestrateur.</div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const t = message.trim();
                if (!t) return;
                void commands.messageAgent(sel.id, t).then(() => pushToast(`Message envoyé à ${sel.name}`), () => {});
                setMessage('');
              }}
              style={{ display: 'flex', gap: 6 }}
            >
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={`Message à ${sel.name}…`}
                style={{ flex: 1, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 10px', color: '#f8fafc', fontSize: 12 }}
              />
              <button type="submit" style={btn('#14b8a6')}>
                Envoyer
              </button>
            </form>
          </>
        )}
      </div>

      {/* 2 · Kanban wall */}
      <div style={col}>
        <div style={title}>2 · MUR KANBAN · glisse un post-it sur un pupitre pour l’assigner</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, minHeight: 300 }}>
          {[
            { k: 'todo', label: `À faire (${todo.length})`, items: todo.map((i) => ({ key: `i${i.number}`, n: i.number, title: i.title, sub: i.labels.join(' · '), drag: true, color: '#fde68a' })) },
            { k: 'doing', label: `En cours (${working.length})`, items: working.map((a) => ({ key: `a${a.id}`, n: a.issueNumber!, title: a.task, sub: a.name, drag: false, color: '#bae6fd' })) },
            { k: 'review', label: `En revue (${open.length})`, items: open.map((p) => ({ key: `p${p.number}`, n: p.number, title: p.title, sub: p.qa ? QA_LOOK[p.qa.status].label : 'pas encore en QA', drag: false, color: '#ddd6fe' })) },
            { k: 'done', label: `Mergé (${merged.length})`, items: merged.map((p) => ({ key: `m${p.number}`, n: p.number, title: p.title, sub: 'mergée', drag: false, color: '#bbf7d0' })) },
          ].map((c) => (
            <div key={c.k} data-testid={`kanban-${c.k}`} style={{ background: 'rgba(255,255,255,0.03)', borderRadius: 10, padding: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: '#94a3b8' }}>{c.label}</div>
              {c.items.map((it, idx) => (
                <div
                  key={it.key}
                  draggable={it.drag}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/issue', String(it.n));
                    setDragIssue(it.n);
                  }}
                  onDragEnd={() => setDragIssue(null)}
                  title={it.drag ? 'Glisse ce post-it sur un pupitre' : undefined}
                  style={{
                    background: it.color,
                    color: '#1e293b',
                    borderRadius: 3,
                    padding: '6px 7px',
                    fontSize: 11,
                    lineHeight: 1.3,
                    cursor: it.drag ? 'grab' : 'default',
                    transform: `rotate(${((idx * 37) % 5) - 2}deg)`,
                    boxShadow: dragIssue === it.n ? '0 10px 18px rgba(0,0,0,0.5)' : '0 2px 4px rgba(0,0,0,0.3)',
                  }}
                >
                  <strong>#{it.n}</strong> {it.title}
                  <div style={{ fontSize: 9.5, opacity: 0.7, marginTop: 2 }}>{it.sub}</div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const t = newPostIt.trim();
            if (!t) return;
            void commands.createIssue(floor.repoId, t, 'Posé depuis Madinat (mur Kanban).').then((r) => pushToast(`Post-it #${r.number} ajouté au mur`), () => {});
            setNewPostIt('');
          }}
          style={{ display: 'flex', gap: 6 }}
        >
          <input
            value={newPostIt}
            onChange={(e) => setNewPostIt(e.target.value)}
            placeholder="Nouveau post-it (devient une issue GitHub)…"
            style={{ flex: 1, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 10px', color: '#f8fafc', fontSize: 12 }}
          />
          <button type="submit" style={btn('#fde68a')}>
            + Post-it
          </button>
        </form>
      </div>

      {/* 3 · Escrow, Gong & preview */}
      <div style={col}>
        <div style={title}>3 · ESCROW S0 · GONG D’OR · MONITEUR</div>
        {open.length === 0 && <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Aucune PR ouverte sur cet étage.</div>}
        {open.map((p) => {
          const look = p.qa ? QA_LOOK[p.qa.status] : { label: 'PAS EN QA', color: '#64748b' };
          return (
            <div key={p.number} data-testid="escrow" style={{ border: `1px solid ${look.color}`, borderRadius: 10, padding: 9, background: 'rgba(255,255,255,0.03)' }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>
                PR #{p.number} · {p.title}
              </div>
              <div style={{ fontSize: 10.5, fontWeight: 800, color: look.color, marginTop: 3 }}>
                {look.label}
                {p.qa ? ` · tour ${p.qa.round}` : ''} · checks {p.checks}
              </div>
              {p.qa?.summary && <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 4 }}>{p.qa.summary}</div>}
              {p.qa?.checks.length ? (
                <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 4 }}>{p.qa.checks.map((c) => `${c.result === 'pass' ? '✓' : c.result === 'fail' ? '✗' : '–'} ${c.name}`).join(' · ')}</div>
              ) : null}
              {p.qa?.mergeNote && <div style={{ fontSize: 10.5, color: '#fde68a', marginTop: 4 }}>{p.qa.mergeNote}</div>}
              <div style={{ display: 'flex', gap: 6, marginTop: 7, flexWrap: 'wrap' }}>
                <button
                  data-testid="gong"
                  disabled={p.qa?.status !== 'passed'}
                  title={p.qa?.status === 'passed' ? 'Merger cette PR' : 'Le Gong ne sonne qu’après une QA réussie par un autre agent'}
                  onClick={() => void gong(p)}
                  style={{ ...btn(p.qa?.status === 'passed' ? '#f59e0b' : 'rgba(255,255,255,0.08)', p.qa?.status === 'passed' ? '#0f172a' : '#64748b'), cursor: p.qa?.status === 'passed' ? 'pointer' : 'not-allowed' }}
                >
                  🔔 Gong (merge)
                </button>
                {!p.qa && (
                  <button onClick={() => void commands.sendToQa(floor.repoId, p.number).catch(() => {})} style={btn('#38bdf8')}>
                    Envoyer en QA
                  </button>
                )}
                {(p.qa?.status === 'needs-human' || p.qa?.status === 'failed') && (
                  <button
                    onClick={() => {
                      const note = window.prompt('Ce que le dev doit corriger :');
                      if (note) void commands.sendBack(floor.repoId, p.number, note).catch(() => {});
                    }}
                    style={btn('#fbbf24')}
                  >
                    Renvoyer au dev
                  </button>
                )}
                <button onClick={() => setPreviewPr(p.number)} style={btn('rgba(255,255,255,0.1)', '#e2e8f0')}>
                  Théâtre PR
                </button>
                <a href={p.url} target="_blank" rel="noreferrer" style={{ ...btn('rgba(255,255,255,0.06)', '#cbd5e1'), textDecoration: 'none' }}>
                  GitHub ↗
                </a>
              </div>
            </div>
          );
        })}
        <div style={{ ...title, color: '#5eead4', marginTop: 6 }}>MONITEUR · {previewPr ? `PR #${previewPr}` : (floor.preview?.ref ?? 'branche principale')}</div>
        <PreviewMonitor repoId={floor.repoId} preview={previewing} pr={previewPr} onBack={() => setPreviewPr(null)} />
      </div>
    </div>
  );
};

const PreviewMonitor: React.FC<{ repoId: string; preview: MadinatFloor['preview']; pr: number | null; onBack: () => void }> = ({ repoId, preview, pr, onBack }) => {
  const [mobile, setMobile] = useState(false);
  const [started, setStarted] = useState<number | null>(null);
  const running = pr == null && preview?.status === 'running';
  const port = pr != null ? started : running ? preview!.port : null;
  return (
    <div data-testid="preview-monitor" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        {!running && pr == null && (
          <button onClick={() => void commands.startPreview(repoId).catch(() => {})} style={btn('#14b8a6')}>
            ▶ Lancer l’app {preview?.status && preview.status !== 'stopped' ? `(${preview.status})` : ''}
          </button>
        )}
        {pr != null && started == null && (
          <button
            onClick={() =>
              void fetch(`/cf/api/repos/${encodeURIComponent(repoId)}/pr-previews/${pr}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
                .then((r) => r.json())
                .then((v: { port?: number }) => setStarted(v.port ?? null))
            }
            style={btn('#a78bfa')}
          >
            ▶ Lancer la PR #{pr}
          </button>
        )}
        {pr != null && (
          <button onClick={onBack} style={btn('rgba(255,255,255,0.1)', '#e2e8f0')}>
            ← Principale
          </button>
        )}
        <button onClick={() => setMobile((m) => !m)} style={btn('rgba(255,255,255,0.1)', '#e2e8f0')}>
          {mobile ? '🖥 Bureau' : '📱 Téléphone'}
        </button>
      </div>
      {port != null ? (
        <iframe
          title="preview"
          src={previewSrc(port)}
          style={{ width: mobile ? 260 : '100%', height: mobile ? 460 : 260, alignSelf: 'center', border: '6px solid #1e293b', borderRadius: mobile ? 22 : 8, background: '#fff' }}
        />
      ) : (
        <div style={{ height: 120, borderRadius: 8, border: '1px dashed rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', fontSize: 12 }}>
          écran éteint
        </div>
      )}
    </div>
  );
};
