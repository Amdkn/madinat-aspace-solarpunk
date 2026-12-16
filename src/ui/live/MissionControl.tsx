// Mission Control (S2.5, F-24) + the founder's guards and receipts (P6, F-60..63).
// Every figure here comes from the orchestrator snapshot or the gateway (/api/*). Without a gateway the panel
// says so instead of showing invented numbers.
import React, { useEffect, useState } from 'react';
import { V6WorkgraphPanel } from './V6WorkgraphPanel';
import { useGateway, useOrchestrator, waitingAgentsOf } from '../../orchestrator/useOrchestrator';
import {
  type GatewayEvent,
  type Harmony,
  putHarmony,
  type TapeVerify,
  useEvents,
  useGuards,
  usePortfolio,
  useScorecard,
  useTape,
  verifyTape,
} from '../../orchestrator/useGatewayData';
import { localSolarHour, useWorldStore } from '../../store/useWorldStore';

// ---------- time-lapse of the real day (S2.4) ----------
let replaying = false;
export const replayActive = () => replaying;

const EVENT_LABEL: Record<string, string> = {
  merge: '🔔 PR mergée',
  'pr-opened': '📬 PR ouverte',
  'qa-passed': '✅ QA réussie',
  'qa-failed': '❌ QA échouée',
  'needs-human': '🙋 Besoin de toi',
  hire: '🧑‍💼 Recrutement',
  cost: '💸 Coût',
};
const describe = (e: GatewayEvent) =>
  `${EVENT_LABEL[e.kind] ?? e.kind}${e.pr ? ` #${e.pr}` : ''}${e.repo ? ` · ${e.repo}` : ''}${e.agent ? ` · ${e.agent}` : ''}${e.usd ? ` · $${e.usd.toFixed(2)}` : ''}`;

/** Replays the real events of the last 24 h in ~20 s: the sun moves to each event's real hour and the event is toasted. */
export function replayDay(events: GatewayEvent[], timeZone?: string): () => void {
  const since = Date.now() - 24 * 3600 * 1000;
  const list = events.filter((e) => e.at >= since && e.kind !== 'cost').sort((a, b) => a.at - b.at);
  const st = useWorldStore.getState();
  if (!list.length) {
    useWorldStore.setState({ toastMessage: 'Time-lapse : aucun événement réel dans les dernières 24 h.' });
    return () => undefined;
  }
  replaying = true;
  st.setTimelapseSpeed(0);
  const hourOf = (t: number) => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t));
    return Number(parts.find((x) => x.type === 'hour')?.value ?? 0) + Number(parts.find((x) => x.type === 'minute')?.value ?? 0) / 60;
  };
  const step = Math.max(350, Math.min(1500, 20000 / list.length));
  let i = 0;
  const timer = window.setInterval(() => {
    if (i >= list.length) {
      window.clearInterval(timer);
      replaying = false;
      useWorldStore.getState().setSolarHour(localSolarHour(timeZone));
      useWorldStore.setState({ toastMessage: `Time-lapse terminé : ${list.length} événements réels rejoués.` });
      return;
    }
    const e = list[i++];
    useWorldStore.getState().setSolarHour(hourOf(e.at));
    useWorldStore.setState({ toastMessage: `⏩ ${new Date(e.at).toLocaleTimeString('fr-FR', { timeZone, hour: '2-digit', minute: '2-digit' })} · ${describe(e)}` });
  }, step);
  return () => {
    window.clearInterval(timer);
    replaying = false;
  };
}

// ---------- small pieces ----------
const card: React.CSSProperties = { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 12 };
const Kpi: React.FC<{ label: string; value: React.ReactNode; tone?: string; testid?: string }> = ({ label, value, tone = '#f8fafc', testid }) => (
  <div style={card} data-testid={testid}>
    <div style={{ fontSize: 10.5, color: '#94a3b8', fontWeight: 700, letterSpacing: 0.5 }}>{label}</div>
    <div style={{ fontSize: 22, fontWeight: 800, color: tone, marginTop: 3 }}>{value}</div>
  </div>
);
const NoGateway: React.FC<{ failed?: boolean }> = ({ failed = true }) =>
  failed ? (
    <div style={{ ...card, color: '#fbbf24', fontSize: 12.5 }}>Passerelle Madinat injoignable : rien à afficher. Lance <code>npm run gateway</code>. Aucun chiffre n’est inventé ici.</div>
  ) : (
    <div style={{ ...card, color: '#94a3b8', fontSize: 12.5 }}>Chargement depuis la passerelle…</div>
  );

export type Tab = 'vue' | 'score' | 'events' | 'tape' | 'gardiens' | 'workgraph-v6';
let nextTab: Tab = 'vue';
/** Opens Mission Control on a given tab (HUD chips, keyboard). */
export function openMission(tab: Tab = 'vue') {
  nextTab = tab;
  useWorldStore.getState().setMissionOpen(true);
}
const TABS: { id: Tab; label: string }[] = [
  { id: 'vue', label: '🛰 Vue' },
  { id: 'workgraph-v6', label: 'WorkGraph V6' },
  { id: 'score', label: '🎯 12WY' },
  { id: 'events', label: '📜 Événements' },
  { id: 'tape', label: '🧾 Reçus R10' },
  { id: 'gardiens', label: '🛡 Beth & Jerry' },
];

export const MissionControl: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tab, setTab] = useState<Tab>(() => {
    const t = nextTab;
    nextTab = 'vue';
    return t;
  });
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 61, background: 'rgba(2,6,23,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(6px)' }}>
      <div
        data-testid="mission-control"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 1080, maxWidth: '96vw', height: '86vh', display: 'flex', flexDirection: 'column', background: '#0b1220', border: '1px solid #38bdf8', borderRadius: 18, padding: 20, color: '#f8fafc' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 11, color: '#38bdf8', fontWeight: 800, letterSpacing: 1 }}>MISSION CONTROL · [M]</div>
            <h2 style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>Le cockpit du fondateur</h2>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 12px', fontWeight: 700, cursor: 'pointer' }}>
            ✕ Fermer
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              data-testid={`mc-tab-${t.id}`}
              onClick={() => setTab(t.id)}
              style={{ padding: '7px 12px', borderRadius: 9, fontWeight: 800, fontSize: 12.5, cursor: 'pointer', border: `1px solid ${tab === t.id ? '#38bdf8' : 'rgba(255,255,255,0.12)'}`, background: tab === t.id ? 'rgba(56,189,248,0.16)' : 'transparent', color: '#f8fafc' }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ flex: 1, overflowY: 'auto', marginTop: 14 }}>
          {tab === 'vue' && <Overview />}
          {tab === 'workgraph-v6' && <V6WorkgraphPanel />}
          {tab === 'score' && <ScoreTab />}
          {tab === 'events' && <EventsTab />}
          {tab === 'tape' && <TapeTab />}
          {tab === 'gardiens' && <GuardsTab />}
        </div>
      </div>
    </div>
  );
};

const Overview: React.FC = () => {
  const snap = useOrchestrator((s) => s.snapshot);
  const [portfolio, , pFailed] = usePortfolio();
  const [score, , sFailed] = useScorecard();
  const [guards] = useGuards();
  const live = snap && snap.source !== 'simulated';
  const agents = snap?.agents ?? [];
  const working = agents.filter((a) => a.status === 'working').length;
  const waiting = snap ? waitingAgentsOf(snap).length : 0;
  const pulls = (snap?.floors ?? []).reduce((a, f) => a + f.openPulls, 0);
  const issues = (snap?.floors ?? []).reduce((a, f) => a + f.openIssues, 0);
  const cost = agents.reduce((a, x) => a + (x.costUsd ?? 0), 0);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontSize: 12, color: live ? '#4ade80' : '#fbbf24', fontWeight: 700 }}>
        {live ? `LIVE · ${snap.source}${snap.demo ? ' (démo)' : ''} · instantané ${new Date(snap.updatedAt).toLocaleTimeString('fr-FR')}` : 'SIMULÉ · aucun orchestrateur branché'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 10 }}>
        <Kpi testid="mc-kpi-agents" label="AGENTS" value={agents.length} />
        <Kpi label="AU TRAVAIL" value={working} tone="#4ade80" />
        <Kpi label="T’ATTENDENT" value={waiting} tone={waiting ? '#fbbf24' : '#f8fafc'} />
        <Kpi label="ISSUES OUVERTES" value={issues} />
        <Kpi label="PR OUVERTES" value={pulls} />
        <Kpi label="COÛT CUMULÉ" value={`$${cost.toFixed(2)}`} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 12 }}>
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 13 }}>Portefeuille LD01 (dans l’ordre du fondateur)</div>
          {!portfolio ? (
            <NoGateway failed={pFailed} />
          ) : (
            <table style={{ width: '100%', fontSize: 12, marginTop: 8, borderCollapse: 'collapse' }} data-testid="mc-portfolio">
              <thead>
                <tr style={{ color: '#94a3b8', textAlign: 'left' }}>
                  <th>#</th>
                  <th>Entreprise</th>
                  <th>Étages</th>
                  <th>Agents</th>
                  <th>Issues</th>
                  <th>PR</th>
                  <th>Merges</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.companies.map((c) => (
                  <tr key={c.id} style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                    <td>{c.order}</td>
                    <td style={{ color: c.color, fontWeight: 800 }}>
                      {c.name} {!c.live && <span style={{ color: '#64748b', fontWeight: 600 }}>(pas encore d’étage)</span>}
                    </td>
                    <td>{c.floors.join(', ') || '—'}</td>
                    <td>
                      {c.working}/{c.agents}
                    </td>
                    <td>{c.openIssues}</td>
                    <td>{c.openPulls}</td>
                    <td>{c.merges}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div style={card}>
          <div style={{ fontWeight: 800, fontSize: 13 }}>Cette semaine</div>
          {!score ? (
            <NoGateway failed={sFailed} />
          ) : (
            <div style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.7 }}>
              <div>
                <b>{score.week.label}</b> du {score.week.from} au {score.week.to}
              </div>
              <div>
                Exécution : <b style={{ color: (score.week.execution ?? 0) >= 85 ? '#4ade80' : '#fbbf24' }}>{score.week.execution ?? '—'} %</b> ({score.week.tactics.done}/{score.week.tactics.planned} tactiques)
              </div>
              <div>
                Merges {score.week.merges} · PR {score.week.prsOpened} · QA ✓{score.week.qaPassed} ✗{score.week.qaFailed}
              </div>
              <div>
                Reçus R10 {score.week.receipts} (dont {score.week.held} retenus) · coût ${score.week.costUsd}
              </div>
            </div>
          )}
          {guards && (
            <div style={{ marginTop: 10, fontSize: 12, color: guards.hold ? '#fbbf24' : '#4ade80', fontWeight: 700 }} data-testid="mc-hold">
              {guards.hold ? `⏸ ${guards.hold}` : '▶ Dispatch ouvert (Beth et Jerry sont d’accord)'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ScoreTab: React.FC = () => {
  const [score, , failed] = useScorecard();
  if (!score) return <NoGateway failed={failed} />;
  const max = Math.max(1, ...score.weeks.map((w) => w.merges + w.prsOpened));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="mc-scorecard">
      <div style={{ fontSize: 12.5, color: '#cbd5e1' }}>
        Cycle 12WY Madinat : S01 = 12 oct. 2026. Semaine courante <b>S{String(score.current).padStart(2, '0')}</b>. Seuil d’exécution visé : 85 %.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 6, alignItems: 'end', height: 170, ...card }}>
        {score.weeks.map((w) => {
          const h = ((w.merges + w.prsOpened) / max) * 110;
          const isNow = w.week === score.current;
          return (
            <div key={w.week} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>{w.execution == null ? '' : `${w.execution}%`}</div>
              <div title={`${w.merges} merges · ${w.prsOpened} PR`} style={{ width: '70%', height: Math.max(2, h), background: isNow ? '#38bdf8' : '#334155', borderRadius: 4 }} />
              <div style={{ fontSize: 10.5, fontWeight: isNow ? 800 : 600, color: isNow ? '#38bdf8' : '#94a3b8' }}>{w.label}</div>
            </div>
          );
        })}
      </div>
      <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ color: '#94a3b8', textAlign: 'left' }}>
            {['Sem.', 'Du', 'Exécution', 'Tactiques', 'Merges', 'PR', 'QA ✓/✗', 'Besoin humain', 'Recrues', 'Reçus', 'Coût'].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {score.weeks.map((w) => (
            <tr key={w.week} style={{ borderTop: '1px solid rgba(255,255,255,0.07)', color: w.week === score.current ? '#38bdf8' : '#e2e8f0' }}>
              <td>{w.label}</td>
              <td>{w.from}</td>
              <td>{w.execution == null ? '—' : `${w.execution} %`}</td>
              <td>
                {w.tactics.done}/{w.tactics.planned}
              </td>
              <td>{w.merges}</td>
              <td>{w.prsOpened}</td>
              <td>
                {w.qaPassed}/{w.qaFailed}
              </td>
              <td>{w.needsHuman}</td>
              <td>{w.hires}</td>
              <td>{w.receipts}</td>
              <td>${w.costUsd}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const EventsTab: React.FC = () => {
  const [data, , failed] = useEvents();
  const tz = useGateway((s) => s.config?.timeZone);
  const [stop, setStop] = useState<null | (() => void)>(null);
  useEffect(() => () => stop?.(), [stop]);
  if (!data) return <NoGateway failed={failed} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button
          data-testid="mc-replay"
          onClick={() => {
            stop?.();
            setStop(() => replayDay(data.events, tz));
          }}
          style={{ padding: '7px 12px', borderRadius: 9, fontWeight: 800, cursor: 'pointer', border: '1px solid #f59e0b', background: 'rgba(245,158,11,0.15)', color: '#fde68a' }}
        >
          ⏩ Time-lapse de la journée réelle
        </button>
        <span style={{ fontSize: 11.5, color: '#94a3b8' }}>Le soleil se place à l’heure réelle de chaque événement des dernières 24 h.</span>
      </div>
      <div style={{ ...card, fontFamily: 'ui-monospace, monospace', fontSize: 12 }} data-testid="mc-events">
        {data.events.length === 0 && <div style={{ color: '#94a3b8' }}>Aucun événement pour l’instant.</div>}
        {data.events.map((e, i) => (
          <div key={i} style={{ padding: '3px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ color: '#64748b' }}>{new Date(e.at).toLocaleString('fr-FR', { timeZone: tz })}</span> {describe(e)}
            {e.title ? <span style={{ color: '#94a3b8' }}> · {e.title}</span> : null}
          </div>
        ))}
      </div>
    </div>
  );
};

const TapeTab: React.FC = () => {
  const [tape, refresh, failed] = useTape(150);
  const [check, setCheck] = useState<TapeVerify | null>(null);
  if (!tape) return <NoGateway failed={failed} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} data-testid="mc-tape">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12.5 }}>
          <b>aspace.tape</b> · {tape.count} reçus · tête <code style={{ color: '#a5b4fc' }}>{tape.head?.slice(0, 16) ?? '—'}</code>
        </div>
        <button
          data-testid="mc-verify"
          onClick={async () => {
            setCheck(await verifyTape());
            refresh();
          }}
          style={{ padding: '6px 11px', borderRadius: 9, fontWeight: 800, cursor: 'pointer', border: '1px solid #a5b4fc', background: 'rgba(165,180,252,0.12)', color: '#e0e7ff' }}
        >
          🔗 Vérifier la chaîne
        </button>
        {check && (
          <span data-testid="mc-verify-result" style={{ fontWeight: 800, fontSize: 12.5, color: check.ok ? '#4ade80' : '#f87171' }}>
            {check.ok ? `✓ Chaîne intacte (${check.count} reçus relus sur disque)` : `✗ Chaîne rompue au reçu n°${check.brokenAt}`}
          </span>
        )}
      </div>
      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>Chaque commande (assigner, merger, parler au CEO, recruter…) laisse un reçu chaîné par sha256. Une ligne modifiée ou retirée casse la chaîne.</div>
      <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', fontFamily: 'ui-monospace, monospace' }}>
        <thead>
          <tr style={{ color: '#94a3b8', textAlign: 'left' }}>
            {['n°', 'quand', 'qui', 'action', 'cible', 'résultat', 'hash'].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tape.receipts.map((r) => (
            <tr key={r.hash} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <td>{r.seq}</td>
              <td>{new Date(r.at).toLocaleString('fr-FR')}</td>
              <td>{r.actor}</td>
              <td style={{ color: '#fde68a' }}>{r.action}</td>
              <td>{r.target ?? '—'}</td>
              <td style={{ color: r.result?.held ? '#fbbf24' : r.result?.ok === false ? '#f87171' : '#4ade80' }}>
                {r.result?.held ? `⏸ retenu` : (r.result?.status ?? '—')}
                {r.idem ? ' · idem' : ''}
              </td>
              <td style={{ color: '#a5b4fc' }}>{r.hash.slice(0, 12)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const GAUGE_LABEL: Record<keyof Harmony, string> = { sante: '🫀 Santé', social: '🤝 Social', joie: '☀️ Joie', cash: '💰 Cash' };
const GuardsTab: React.FC = () => {
  const [guards, refresh, failed] = useGuards();
  const [draft, setDraft] = useState<Harmony | null>(null);
  useEffect(() => {
    if (guards && !draft) setDraft(guards.harmony);
  }, [guards, draft]);
  if (!guards || !draft) return <NoGateway failed={failed} />;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }} data-testid="mc-guards">
      <div style={card}>
        <div style={{ fontWeight: 800 }}>🌙 Beth · heures calmes</div>
        <div style={{ fontSize: 12.5, marginTop: 6, lineHeight: 1.6 }}>
          Aucun nouveau dispatch entre <b>{guards.quietHours[0]} h</b> et <b>{guards.quietHours[1]} h</b> ({guards.timeZone}). Pendant ces heures, la passerelle coupe l’auto-assignation des étages et la rétablit au réveil.
        </div>
        <div data-testid="mc-beth" style={{ marginTop: 8, fontWeight: 800, color: guards.bethQuiet ? '#fbbf24' : '#4ade80' }}>
          {guards.bethQuiet ? `⏸ Heures calmes en cours${guards.bethPausedFloors.length ? ` · étages en pause : ${guards.bethPausedFloors.join(', ')}` : ''}` : '▶ Hors heures calmes'}
        </div>
      </div>
      <div style={card}>
        <div style={{ fontWeight: 800 }}>🧭 Jerry · jauges d’harmonie</div>
        <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Une jauge sous 3/10 suspend tout nouveau dispatch : le fondateur passe avant le travail.</div>
        {(Object.keys(GAUGE_LABEL) as (keyof Harmony)[]).map((g) => (
          <div key={g} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
            <span style={{ width: 90, fontSize: 12.5 }}>{GAUGE_LABEL[g]}</span>
            <input data-testid={`mc-gauge-${g}`} type="range" min={0} max={10} value={draft[g]} onChange={(e) => setDraft({ ...draft, [g]: Number(e.target.value) })} style={{ flex: 1 }} />
            <b style={{ width: 28, color: draft[g] < 3 ? '#f87171' : '#f8fafc' }}>{draft[g]}</b>
          </div>
        ))}
        <button
          data-testid="mc-harmony-save"
          onClick={async () => {
            const r = await putHarmony(draft);
            if (r) {
              useWorldStore.setState({ toastMessage: r.jerryLow.length ? `⏸ Jerry retient le dispatch : ${r.jerryLow.join(', ')} trop bas` : '▶ Jauges enregistrées : dispatch ouvert' });
              refresh();
            }
          }}
          style={{ marginTop: 10, padding: '7px 12px', borderRadius: 9, fontWeight: 800, cursor: 'pointer', border: '1px solid #4ade80', background: 'rgba(74,222,128,0.12)', color: '#bbf7d0' }}
        >
          Enregistrer (reçu R10)
        </button>
      </div>
      <div style={{ ...card, gridColumn: '1 / span 2', fontWeight: 800, color: guards.hold ? '#fbbf24' : '#4ade80' }} data-testid="mc-guard-state">
        {guards.hold ? `⏸ ${guards.hold}` : '▶ Dispatch ouvert'}
      </div>
    </div>
  );
};

/** HUD chips (P6, F-61/F-62): Beth's quiet hours and Jerry's gauges, always visible; a click opens the guards tab. */
export const GuardChips: React.FC = () => {
  const [guards] = useGuards();
  if (!guards) return null;
  const low = guards.jerryLow.length > 0;
  const chip = (tone: string): React.CSSProperties => ({ background: `${tone}22`, border: `1px solid ${tone}`, color: tone, padding: '3px 7px', borderRadius: 7, fontSize: 11, fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' });
  return (
    <>
      <button data-testid="beth-chip" title={`Beth : heures calmes ${guards.quietHours[0]} h–${guards.quietHours[1]} h (${guards.timeZone})`} onClick={() => openMission('gardiens')} style={chip(guards.bethQuiet ? '#fbbf24' : '#64748b')}>
        {guards.bethQuiet ? '🌙 Beth : calme' : '🌙'}
      </button>
      <button data-testid="jerry-chip" title="Jerry : jauges d’harmonie" onClick={() => openMission('gardiens')} style={chip(low ? '#f87171' : '#4ade80')}>
        🧭 {(Object.keys(GAUGE_LABEL) as (keyof Harmony)[]).map((g) => guards.harmony[g]).join('·')}
      </button>
    </>
  );
};
