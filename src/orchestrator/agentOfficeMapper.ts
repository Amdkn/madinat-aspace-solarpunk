// Pure translation of Agent Office's websocket frames into Madinat's OrchestratorSnapshot (ADR-001, adapter #2).
// No I/O: the gateway's mirror (gateway/agentOffice.mjs) feeds it, scripts/contract-agent-office.mjs checks it
// against a real `agent-office`. One Agent Office floor = one Madinat floor (pavillon), in the building's order.
import type { AoFloorInfo, AoGhIssue, AoGhPull, AoServerMsg, AoWorker } from './agentOfficeContract.ts';
import type { MadinatAgent, MadinatFloor, OrchestratorSnapshot } from './port.ts';

export interface AoState {
  floors: AoFloorInfo[];
  /** The floor the mirror stands on: Agent Office sends workers, issues and pulls for that one floor. */
  here: string | null;
  workers: Map<string, AoWorker>;
  issues: AoGhIssue[];
  pulls: AoGhPull[];
  chat: { name: string; text: string; at: number }[];
}

export const emptyAoState = (): AoState => ({ floors: [], here: null, workers: new Map(), issues: [], pulls: [], chat: [] });

/** Folds one frame in; false when Madinat ignores it. */
export function applyAoMsg(st: AoState, m: AoServerMsg): boolean {
  switch (m.t) {
    case 'welcome':
    case 'floor.enter': {
      const v = m as Extract<AoServerMsg, { t: 'welcome' }>;
      if (v.floors) st.floors = v.floors;
      st.here = v.floor;
      st.workers = new Map(v.workers.map((w) => [w.id, w]));
      st.issues = v.issues?.items ?? [];
      st.pulls = v.pulls?.items ?? [];
      if (v.chat) st.chat = v.chat.slice(-60);
      return true;
    }
    case 'floors':
      st.floors = (m as { floors: AoFloorInfo[] }).floors;
      return true;
    case 'worker.update': {
      const w = (m as { worker: AoWorker }).worker;
      st.workers.set(w.id, w);
      return true;
    }
    case 'worker.remove':
      st.workers.delete((m as { workerId: string }).workerId);
      return true;
    case 'gh.issues':
      st.issues = (m as { state: { items: AoGhIssue[] } }).state.items ?? [];
      return true;
    case 'gh.pulls':
      st.pulls = (m as { state: { items: AoGhPull[] } }).state.items ?? [];
      return true;
    default:
      return false;
  }
}

const STATUS: Record<AoWorker['status'], string> = {
  starting: 'working',
  working: 'working',
  idle: 'idle',
  needs_input: 'waiting',
  done: 'done',
  exited: 'idle',
  offline: 'idle',
};

export function aoAgent(w: AoWorker, floor: number, repoId: string): MadinatAgent {
  return {
    id: w.id,
    name: w.name,
    role: 'agent',
    floor,
    status: STATUS[w.status] ?? w.status,
    task: w.task?.name ?? w.title ?? w.prompt?.slice(0, 120) ?? (w.kind === 'shell' ? 'terminal partagé' : ''),
    prNumber: w.pr?.number ?? null,
    prUrl: w.pr?.url ?? null,
    costUsd: w.usage?.costKnown === false ? 0 : (w.usage?.cost ?? 0),
    cloud: false,
    waiting: w.status === 'needs_input' ? { reason: 'needs-input', since: w.waitingSince ?? w.createdAt } : null,
    repoId,
    issueNumber: null,
    terminal: true,
    cli: w.kind === 'shell' ? 'shell' : (w.provider ?? 'claude'),
    model: w.model ?? w.usage?.model ?? '',
  };
}

export function toAoSnapshot(st: AoState, at = Date.now()): OrchestratorSnapshot {
  const floors: MadinatFloor[] = st.floors.map((f, i) => {
    const here = f.id === st.here;
    return {
      floor: i + 1,
      repoId: f.repo ?? f.name,
      description: f.dir,
      url: f.repo ? `https://github.com/${f.repo}` : '',
      openIssues: here ? st.issues.length : 0,
      openPulls: here ? st.pulls.length : 0,
      autoAssign: false,
      autoMerge: false,
      mission: '',
      issues: here ? st.issues.map((x) => ({ number: x.number, title: x.title, url: x.url ?? '', labels: (x.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)) })) : [],
      pulls: here
        ? st.pulls.map((p) => ({ number: p.number, title: p.title, url: p.url ?? '', state: 'OPEN' as const, draft: !!p.isDraft, checks: '', closesIssues: [], qa: null }))
        : [],
      preview: null,
    };
  });
  const hereIdx = st.floors.findIndex((f) => f.id === st.here);
  const agents = hereIdx < 0 ? [] : [...st.workers.values()].map((w) => aoAgent(w, hereIdx + 1, floors[hereIdx].repoId));
  return {
    source: 'agentOffice',
    demo: false,
    floors,
    agents,
    pendingHires: 0,
    hireRequests: [],
    messages: st.chat.map((c, i) => ({ id: i, from: 'office' as const, text: `${c.name} : ${c.text}`, at: c.at })),
    updatedAt: at,
  };
}
