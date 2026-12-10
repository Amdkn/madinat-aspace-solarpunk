// The part of Cubefarm's websocket contract (cubefarm shared/types.ts: WorldSnapshot, ServerEvent) that Madinat reads.
// Copied by hand on purpose (ADR-001: no fork, no import): fields Madinat doesn't use are left out.

export interface CfPull {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  isDraft?: boolean;
  checks?: 'pending' | 'passing' | 'failing' | 'none';
  mergeState?: string;
  closesIssues?: number[];
  mergedAt?: string | null;
  additions?: number;
  deletions?: number;
}

export interface CfIssue {
  number: number;
  title: string;
  url: string;
  labels: string[];
}

export interface CfPreview {
  status: string;
  port: number;
  url: string | null;
  ref: string | null;
  pr: number | null;
}

export interface CfRepo {
  id: string;
  fullName: string;
  description: string;
  url: string;
  floor: number;
  autoAssign?: boolean;
  autoMerge?: boolean;
  mission?: string;
  summary?: string;
  issues: CfIssue[];
  pulls: CfPull[];
  preview?: CfPreview;
}

export interface CfAgent {
  id: string;
  name: string;
  repoId: string;
  role: 'agent' | 'ceo';
  status: 'idle' | 'preparing' | 'working' | 'done' | 'error' | 'stopped';
  task: 'issue' | 'qa' | 'fix' | null;
  issueNumber: number | null;
  issueTitle: string | null;
  prNumber: number | null;
  prUrl: string | null;
  startedAt: number | null;
  endedAt: number | null;
  costUsd: number;
  host?: 'local' | 'box';
  needsSignIn?: boolean;
  lastError: string | null;
  terminal?: boolean;
  cli?: string;
  model?: string;
}

export interface CfQa {
  repoId: string;
  prNumber: number;
  status: 'queued' | 'testing' | 'passed' | 'failed' | 'fixing' | 'needs-human';
  devAgentId: string | null;
  qaAgentId?: string | null;
  round?: number;
  summary?: string | null;
  checks?: { name: string; result: 'pass' | 'fail' | 'skip'; details: string }[];
  mergeNote?: string | null;
  updatedAt: number;
}

export interface CfMessage {
  id: number;
  from: 'ceo' | 'manager' | 'office';
  text: string;
  at: number;
  requestId?: string;
}

export interface CfHireRequest {
  id: string;
  kind?: 'hire' | 'let-go';
  repoId?: string;
  name?: string;
  reason?: string;
  cli?: string;
  model?: string;
  host?: string;
  status?: string;
}

export interface CfSnapshot {
  demo: boolean;
  repos: CfRepo[];
  agents: CfAgent[];
  qa: CfQa[];
  requests: CfHireRequest[];
  messages?: CfMessage[];
}

export type CfServerEvent =
  | { type: 'snapshot'; data: CfSnapshot }
  | { type: 'repo'; repo: CfRepo }
  | { type: 'repos'; repos: (Partial<CfRepo> & { id: string })[] }
  | { type: 'repoRemoved'; repoId: string }
  | { type: 'agent'; agent: CfAgent }
  | { type: 'agents'; agents: (Partial<CfAgent> & { id: string })[] }
  | { type: 'agentRemoved'; agentId: string }
  | { type: 'qa'; qa: CfQa }
  | { type: 'qaRemoved'; repoId: string; prNumber: number }
  | { type: 'request'; request: CfHireRequest }
  | { type: 'message'; message: CfMessage }
  | { type: string; [k: string]: unknown };
