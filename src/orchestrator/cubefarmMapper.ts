// Pure translation of Cubefarm's websocket events into Madinat's OrchestratorSnapshot. No I/O: the contract test
// (scripts/contract-cubefarm.mjs) drives it against a real `cubefarm --demo`.
import type { CfAgent, CfHireRequest, CfMessage, CfQa, CfRepo, CfServerEvent, CfSnapshot } from './cubefarmContract.ts';
import type { MadinatAgent, MadinatFloor, MadinatPull, OrchestratorSnapshot, WaitReason } from './port.ts';

/** Cubefarm's state as last received, kept whole so patches can be folded in. */
export interface CfState {
  demo: boolean;
  repos: Map<string, CfRepo>;
  agents: Map<string, CfAgent>;
  qa: Map<string, CfQa>;
  pendingHires: Set<string>;
  requests: Map<string, CfHireRequest>;
  messages: CfMessage[];
}

export function emptyCfState(): CfState {
  return { demo: false, repos: new Map(), agents: new Map(), qa: new Map(), pendingHires: new Set(), requests: new Map(), messages: [] };
}

const MAX_MESSAGES = 60;

const qaKey = (repoId: string, pr: number) => `${repoId}#${pr}`;

export function fromSnapshot(s: CfSnapshot): CfState {
  return {
    demo: s.demo,
    repos: new Map(s.repos.map((r) => [r.id, r])),
    agents: new Map(s.agents.map((a) => [a.id, a])),
    qa: new Map(s.qa.map((q) => [qaKey(q.repoId, q.prNumber), q])),
    pendingHires: new Set(s.requests.filter((r) => !r.status || r.status === 'pending').map((r) => r.id)),
    requests: new Map(s.requests.map((r) => [r.id, r])),
    messages: (s.messages ?? []).slice(-MAX_MESSAGES),
  };
}

/** Folds one event into the state; returns false for events Madinat ignores (no redraw needed). */
export function applyCfEvent(st: CfState, ev: CfServerEvent): boolean {
  switch (ev.type) {
    case 'snapshot':
      Object.assign(st, fromSnapshot((ev as { data: CfSnapshot }).data));
      return true;
    case 'repo': {
      const r = (ev as { repo: CfRepo }).repo;
      st.repos.set(r.id, r);
      return true;
    }
    case 'repos':
      for (const p of (ev as { repos: (Partial<CfRepo> & { id: string })[] }).repos) {
        const cur = st.repos.get(p.id);
        if (cur) st.repos.set(p.id, { ...cur, ...p });
      }
      return true;
    case 'repoRemoved':
      st.repos.delete((ev as { repoId: string }).repoId);
      return true;
    case 'agent': {
      const a = (ev as { agent: CfAgent }).agent;
      st.agents.set(a.id, a);
      return true;
    }
    case 'agents':
      for (const p of (ev as { agents: (Partial<CfAgent> & { id: string })[] }).agents) {
        const cur = st.agents.get(p.id);
        if (cur) st.agents.set(p.id, { ...cur, ...p });
      }
      return true;
    case 'agentRemoved':
      st.agents.delete((ev as { agentId: string }).agentId);
      return true;
    case 'qa': {
      const q = (ev as { qa: CfQa }).qa;
      st.qa.set(qaKey(q.repoId, q.prNumber), q);
      return true;
    }
    case 'qaRemoved': {
      const e = ev as { repoId: string; prNumber: number };
      st.qa.delete(qaKey(e.repoId, e.prNumber));
      return true;
    }
    case 'request': {
      const r = (ev as { request: CfHireRequest }).request;
      st.requests.set(r.id, r);
      if (!r.status || r.status === 'pending') st.pendingHires.add(r.id);
      else st.pendingHires.delete(r.id);
      return true;
    }
    case 'message': {
      const m = (ev as { message: CfMessage }).message;
      st.messages = [...st.messages.filter((x) => x.id !== m.id), m].slice(-MAX_MESSAGES);
      return true;
    }
    default:
      return false;
  }
}

function waitOf(a: CfAgent, st: CfState): MadinatAgent['waiting'] {
  const since = a.endedAt ?? a.startedAt ?? 0;
  let reason: WaitReason | null = null;
  if (a.needsSignIn) reason = 'sign-in';
  else if (a.status === 'error') reason = 'error';
  else if (a.prNumber != null) {
    const qa = st.qa.get(qaKey(a.repoId, a.prNumber));
    if (qa?.status === 'needs-human') return { reason: 'qa-needs-human', since: qa.updatedAt };
    if (a.status === 'done' && qa?.status === 'passed') reason = 'pr-ready';
  }
  return reason ? { reason, since } : null;
}

const TASK_LABEL: Record<NonNullable<CfAgent['task']>, string> = { issue: 'Construit', qa: 'Teste', fix: 'Corrige' };

function taskOf(a: CfAgent): string {
  if (a.role === 'ceo') return 'Dirige l’entreprise (CEO)';
  if (!a.issueTitle) return a.status === 'idle' ? 'Disponible' : a.status;
  const verb = a.task ? TASK_LABEL[a.task] : 'Travaille sur';
  const ref = a.task === 'issue' || !a.prNumber ? `#${a.issueNumber ?? '?'}` : `PR #${a.prNumber}`;
  return `${verb} ${ref} · ${a.issueTitle}`;
}

export function toSnapshot(st: CfState, now = Date.now()): OrchestratorSnapshot {
  const floors: MadinatFloor[] = [...st.repos.values()]
    .sort((a, b) => a.floor - b.floor)
    .map((r) => ({
      floor: r.floor,
      repoId: r.id,
      description: r.description,
      url: r.url,
      openIssues: r.issues.length,
      openPulls: r.pulls.filter((p) => p.state === 'OPEN').length,
      autoAssign: r.autoAssign ?? false,
      autoMerge: r.autoMerge ?? false,
      mission: r.mission ?? r.summary ?? '',
      issues: r.issues.map((i) => ({ number: i.number, title: i.title, url: i.url, labels: i.labels ?? [] })),
      pulls: r.pulls.map((p): MadinatPull => {
        const q = st.qa.get(qaKey(r.id, p.number));
        return {
          number: p.number,
          title: p.title,
          url: p.url,
          state: p.state,
          draft: p.isDraft ?? false,
          checks: p.checks ?? 'none',
          closesIssues: p.closesIssues ?? [],
          qa: q
            ? { status: q.status, round: q.round ?? 1, summary: q.summary ?? null, checks: (q.checks ?? []).map((c) => ({ name: c.name, result: c.result })), mergeNote: q.mergeNote ?? null }
            : null,
        };
      }),
      preview: r.preview ? { status: r.preview.status, port: r.preview.port, url: r.preview.url, ref: r.preview.ref } : null,
    }));
  const floorOf = new Map(floors.map((f) => [f.repoId, f.floor]));
  const agents: MadinatAgent[] = [...st.agents.values()].map((a) => ({
    id: a.id,
    name: a.name,
    role: a.role,
    floor: a.role === 'ceo' ? null : (floorOf.get(a.repoId) ?? null),
    status: a.status,
    task: taskOf(a),
    prNumber: a.prNumber,
    prUrl: a.prUrl,
    costUsd: a.costUsd,
    cloud: a.host === 'box',
    waiting: waitOf(a, st),
    repoId: a.repoId,
    issueNumber: a.issueNumber,
    terminal: a.terminal ?? false,
    cli: a.cli ?? '',
    model: a.model ?? '',
  }));
  const hireRequests = [...st.requests.values()]
    .filter((r) => st.pendingHires.has(r.id))
    .map((r) => ({ id: r.id, kind: r.kind ?? 'hire', repoId: r.repoId ?? '', name: r.name ?? '?', reason: r.reason ?? '', cli: r.cli ?? '', model: r.model ?? '', host: r.host ?? '' }));
  return {
    source: 'cubefarm',
    demo: st.demo,
    floors,
    agents,
    pendingHires: st.pendingHires.size,
    hireRequests,
    messages: st.messages.map((m) => ({ id: m.id, from: m.from, text: m.text, at: m.at })),
    updatedAt: now,
  };
}
