// OrchestratorPort (ADR-001): the one door through which Madinat reads its company. Madinat keeps its own language
// (pavillons, pupitres, Gong); adapters translate an orchestrator (simulated, Cubefarm, later Agent Office) into it.

/** Where the state on screen comes from. Anything 'simulated' is shown with the SIMULÉ badge (F-01, F-02). */
export type OrchestratorSource = 'simulated' | 'cubefarm' | 'agentOffice';

export type ConnectionState = 'offline' | 'connecting' | 'live' | 'error';

/** Why an agent is waiting for the founder (N jumps to the oldest one, F-04). */
export type WaitReason = 'pr-ready' | 'qa-needs-human' | 'error' | 'sign-in' | 'hire-request' | 'needs-input';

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
  repoId: string;
  issueNumber: number | null;
  /** The orchestrator streams this agent's real terminal (Cubefarm /ws/term). */
  terminal: boolean;
  cli: string;
  model: string;
}

export interface MadinatIssue {
  number: number;
  title: string;
  url: string;
  labels: string[];
}

export type QaVerdict = 'queued' | 'testing' | 'passed' | 'failed' | 'fixing' | 'needs-human';

export interface MadinatPull {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  draft: boolean;
  checks: string;
  closesIssues: number[];
  qa: { status: QaVerdict; round: number; summary: string | null; checks: { name: string; result: string }[]; mergeNote: string | null } | null;
}

export interface MadinatMessage {
  id: number;
  from: 'ceo' | 'manager' | 'office';
  text: string;
  at: number;
}

export interface MadinatHireRequest {
  id: string;
  kind: 'hire' | 'let-go';
  repoId: string;
  name: string;
  reason: string;
  cli: string;
  model: string;
  host: string;
}

/** One floor of the orchestrator = one repository = one pavillon. */
export interface MadinatFloor {
  floor: number;
  repoId: string;
  description: string;
  url: string;
  openIssues: number;
  openPulls: number;
  autoAssign: boolean;
  autoMerge: boolean;
  mission: string;
  issues: MadinatIssue[];
  pulls: MadinatPull[];
  preview: { status: string; port: number; url: string | null; ref: string | null } | null;
}

export interface OrchestratorSnapshot {
  source: OrchestratorSource;
  demo: boolean;
  floors: MadinatFloor[];
  agents: MadinatAgent[];
  /** Hire requests waiting in the lobby. */
  pendingHires: number;
  hireRequests: MadinatHireRequest[];
  messages: MadinatMessage[];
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
