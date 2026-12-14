// LIVE adapter for a Cubefarm office (read-only). Cubefarm runs as its own process (`npx cubefarm`, or
// `npx cubefarm --demo` for a free fake company); Madinat listens to its websocket and translates.
// Anti-corruption layer (DDD): Cubefarm's floors, agents, issues, PRs and QA verdicts stop here; the city sees
// WorkItems and LiveAgents with origin 'cubefarm'. Contract copied by hand from cubefarm shared/types.ts
// (v1 ADR-001: no fork, no import) and checked by scripts/contract-cubefarm.mjs against a real `cubefarm --demo`.

import { PAVILION_BY_ID, type PavilionId } from '../ontology';
import type { LiveAgent, LiveItem, WorkStatus } from '../sim';

export interface CfIssue { number: number; title: string; url: string; labels: string[] }
export interface CfPull { number: number; title: string; url: string; state: 'OPEN' | 'CLOSED' | 'MERGED'; isDraft?: boolean; closesIssues?: number[]; checks?: 'pending' | 'passing' | 'failing' | 'none' }
export interface CfRepo { id: string; fullName?: string; floor: number; url: string; description: string; issues: CfIssue[]; pulls: CfPull[] }
export interface CfAgent {
  id: string;
  name: string;
  repoId: string;
  role: 'agent' | 'ceo';
  status: 'idle' | 'preparing' | 'working' | 'done' | 'error' | 'stopped' | string;
  task: 'issue' | 'qa' | 'fix' | null;
  issueNumber: number | null;
  issueTitle: string | null;
  prNumber: number | null;
  needsSignIn?: boolean;
  lastError?: string | null;
}
export interface CfQa { repoId: string; prNumber: number; status: 'queued' | 'testing' | 'passed' | 'failed' | 'fixing' | 'needs-human' }
export interface CfRequest { id: string; kind?: 'hire' | 'let-go'; repoId?: string; name?: string; reason?: string; status?: string }
export interface CfSnapshot { demo: boolean; repos: CfRepo[]; agents: CfAgent[]; qa: CfQa[]; requests: CfRequest[] }

/** A hire / let-go request waiting in the lobby, as the Command Deck shows it. */
export interface LiveRequest { id: string; kind: 'hire' | 'let-go'; name: string; reason: string; pavilion: PavilionId | null }
export type CfEvent = { type: string; [k: string]: unknown };

/** Cubefarm floor (1-based) → pavilion. Floor 1 is the software Forge; the rest follow the value chain. */
export const FLOOR_TO_PAVILION: PavilionId[] = ['rd', 'operations', 'support', 'legal', 'sales', 'marketing', 'hr', 'finance'];

export interface CfState { demo: boolean; repos: Map<string, CfRepo>; agents: Map<string, CfAgent>; qa: Map<string, CfQa>; requests: Map<string, CfRequest> }

export const emptyCfState = (): CfState => ({ demo: false, repos: new Map(), agents: new Map(), qa: new Map(), requests: new Map() });

/** Fold one websocket event into the state. Returns false for events the city ignores. */
export function applyCfEvent(st: CfState, ev: CfEvent): boolean {
  const patch = <T extends { id: string }>(map: Map<string, T>, list: unknown) => {
    for (const p of (list as (Partial<T> & { id: string })[]) ?? []) {
      const cur = map.get(p.id);
      if (cur) map.set(p.id, { ...cur, ...p });
    }
  };
  switch (ev.type) {
    case 'snapshot': {
      const d = ev.data as CfSnapshot;
      st.demo = d.demo;
      st.repos = new Map(d.repos.map((r) => [r.id, r]));
      st.agents = new Map(d.agents.map((a) => [a.id, a]));
      st.qa = new Map((d.qa ?? []).map((q) => [`${q.repoId}#${q.prNumber}`, q]));
      st.requests = new Map((d.requests ?? []).map((r) => [r.id, r]));
      return true;
    }
    case 'repo': {
      const r = ev.repo as CfRepo;
      st.repos.set(r.id, r);
      return true;
    }
    case 'repos':
      patch(st.repos, ev.repos);
      return true;
    case 'repoRemoved':
      st.repos.delete(ev.repoId as string);
      return true;
    case 'agent': {
      const a = ev.agent as CfAgent;
      st.agents.set(a.id, a);
      return true;
    }
    case 'agents':
      patch(st.agents, ev.agents);
      return true;
    case 'agentRemoved':
      st.agents.delete(ev.agentId as string);
      return true;
    case 'qa': {
      const q = ev.qa as CfQa;
      st.qa.set(`${q.repoId}#${q.prNumber}`, q);
      return true;
    }
    case 'request': {
      const r = ev.request as CfRequest;
      st.requests.set(r.id, r);
      return true;
    }
    case 'qaRemoved':
      st.qa.delete(`${ev.repoId as string}#${ev.prNumber as number}`);
      return true;
    default:
      return false;
  }
}

function pavilionOf(st: CfState, repoId: string): PavilionId | null {
  const r = st.repos.get(repoId);
  if (!r || r.floor < 1 || r.floor > FLOOR_TO_PAVILION.length) return null;
  return FLOOR_TO_PAVILION[r.floor - 1];
}

const QA_STATUS: Record<CfQa['status'], WorkStatus> = {
  queued: 'review',
  testing: 'review',
  passed: 'ready',
  failed: 'fix',
  fixing: 'fix',
  'needs-human': 'blocked',
};

/** Pure translation to the city's language. Repos above floor 8 are left out (Madinat has 8 pavilions). */
export function toCity(st: CfState): { items: LiveItem[]; roster: LiveAgent[]; requests: LiveRequest[]; floors: Partial<Record<PavilionId, string>> } {
  const items: LiveItem[] = [];
  const working = new Map<string, CfAgent>();
  for (const a of st.agents.values()) if (a.role === 'agent' && a.issueNumber != null && a.status === 'working') working.set(`${a.repoId}#${a.issueNumber}`, a);
  for (const r of st.repos.values()) {
    const pavilion = pavilionOf(st, r.id);
    if (!pavilion) continue;
    const kind = PAVILION_BY_ID[pavilion].produces;
    const covered = new Set(r.pulls.filter((p) => p.state !== 'CLOSED').flatMap((p) => p.closesIssues ?? []));
    for (const i of r.issues) {
      if (covered.has(i.number)) continue;
      const agent = working.get(`${r.id}#${i.number}`);
      items.push({
        id: `cf:${r.id}#${i.number}`,
        kind,
        title: `Issue #${i.number} — ${i.title}${agent ? ` · ${agent.name}` : ''}`,
        pavilion,
        status: agent ? 'in_progress' : 'backlog',
        assignee: null,
        source: 'live',
        url: i.url,
      });
    }
    for (const p of r.pulls) {
      const qa = st.qa.get(`${r.id}#${p.number}`);
      let status: WorkStatus = p.state === 'MERGED' ? 'merged' : p.state === 'CLOSED' ? 'partial' : qa ? QA_STATUS[qa.status] : 'review';
      // Ready to merge only when QA passed AND CI is not red (the Golden Gong never merges a failing build).
      if (status === 'ready' && p.checks === 'failing') status = 'fix';
      items.push({ id: `cf:${r.id}!${p.number}`, kind, title: `PR #${p.number} — ${p.title}`, pavilion, status, assignee: null, source: 'live', url: p.url });
    }
  }
  const roster: LiveAgent[] = [...st.agents.values()].map((a) => ({
    id: `cf:${a.id}`,
    name: a.name,
    pavilion: a.role === 'ceo' ? null : pavilionOf(st, a.repoId),
    status: a.status,
    task: a.issueTitle ?? (a.task === 'qa' ? `QA PR #${a.prNumber}` : a.task ?? ''),
    waiting: a.status === 'error' || Boolean(a.needsSignIn),
    origin: 'cubefarm',
  }));
  const requests: LiveRequest[] = [...st.requests.values()]
    .filter((r) => !r.status || r.status === 'pending')
    .map((r) => ({ id: r.id, kind: r.kind ?? 'hire', name: r.name ?? 'Agent', reason: r.reason ?? '', pavilion: r.repoId ? pavilionOf(st, r.repoId) : null }));
  const floors: Partial<Record<PavilionId, string>> = {};
  for (const r of st.repos.values()) {
    const p = pavilionOf(st, r.id);
    if (p) floors[p] = r.id;
  }
  return { items, roster, requests, floors };
}

/** Only ws:// or wss:// URLs are accepted from the address bar. */
export function parseWsUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'ws:' || u.protocol === 'wss:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export type CfConnState = 'connecting' | 'live' | 'error';

/** Connect with exponential back-off; snapshots are flushed at most every 500 ms. Returns a stop function. */
export function connectCubefarm(
  url: string,
  onCity: (c: ReturnType<typeof toCity>, demo: boolean) => void,
  onState: (s: CfConnState, detail: string) => void,
): () => void {
  const st = emptyCfState();
  let ws: WebSocket | null = null;
  let stopped = false;
  let delay = 1000;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let flush: ReturnType<typeof setTimeout> | undefined;
  const emit = () => {
    flush = undefined;
    onCity(toCity(st), st.demo);
  };
  const open = () => {
    onState('connecting', url);
    try {
      ws = new WebSocket(url);
    } catch (e) {
      onState('error', (e as Error).message);
      return;
    }
    ws.onmessage = (m) => {
      let ev: CfEvent;
      try {
        ev = JSON.parse(String(m.data));
      } catch {
        return;
      }
      if (!applyCfEvent(st, ev)) return;
      if (ev.type === 'snapshot') {
        delay = 1000;
        onState('live', url);
        emit();
      } else flush ??= setTimeout(emit, 500);
    };
    ws.onerror = () => onState('error', `Impossible de joindre ${url}`);
    ws.onclose = () => {
      if (stopped) return;
      retry = setTimeout(open, delay);
      delay = Math.min(delay * 2, 30_000);
    };
  };
  open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    clearTimeout(flush);
    ws?.close();
  };
}
