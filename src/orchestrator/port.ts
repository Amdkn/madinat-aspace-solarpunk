// OrchestratorPort (ADR-001): the one door through which Madinat reads its company. Madinat keeps its own language
// (pavillons, pupitres, Gong); adapters translate an orchestrator (simulated, Cubefarm, later Agent Office) into it.

/** Where the state on screen comes from. Anything 'simulated' is shown with the SIMULÉ badge (F-01, F-02). */
export type OrchestratorSource = 'simulated' | 'cubefarm';

export type ConnectionState = 'offline' | 'connecting' | 'live' | 'error';

/** Why an agent is waiting for the founder (N jumps to the oldest one, F-04). */
export type WaitReason = 'pr-ready' | 'qa-needs-human' | 'error' | 'sign-in' | 'hire-request';

/** One agent, as Madinat shows it at a pupitre. */
export interface MadinatAgent {
  id: string;
  name: string;
  role: 'agent' | 'ceo';
  /** 1-based floor of the orchestrator; null for the CEO in the lobby. */
  floor: number | null;
  status: string;
  task: string;
  prNumber: number | null;
  prUrl: string | null;
  costUsd: number;
  cloud: boolean;
  waiting: { reason: WaitReason; since: number } | null;
}

/** One floor of the orchestrator = one repository = one pavillon. */
export interface MadinatFloor {
  floor: number;
  repoId: string;
  description: string;
  url: string;
  openIssues: number;
  openPulls: number;
}

export interface OrchestratorSnapshot {
  source: OrchestratorSource;
  demo: boolean;
  floors: MadinatFloor[];
  agents: MadinatAgent[];
  /** Hire requests waiting in the lobby. */
  pendingHires: number;
  updatedAt: number;
}

export interface OrchestratorPort {
  readonly source: OrchestratorSource;
  /** Starts the adapter; returns a stop function. */
  connect(onSnapshot: (s: OrchestratorSnapshot) => void, onState: (c: ConnectionState, detail?: string) => void): () => void;
}

/** The agents waiting for the founder, longest-waiting first. */
export function waitingAgents(s: OrchestratorSnapshot | null): MadinatAgent[] {
  if (!s) return [];
  return s.agents.filter((a) => a.waiting).sort((a, b) => a.waiting!.since - b.waiting!.since);
}
