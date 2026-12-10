// The part of Cubefarm's websocket contract (cubefarm shared/types.ts: WorldSnapshot, ServerEvent) that Madinat reads.
// Copied by hand on purpose (ADR-001: no fork, no import): fields Madinat doesn't use are left out.

export interface CfPull {
  number: number;
  title: string;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
}

export interface CfRepo {
  id: string;
  fullName: string;
  description: string;
  url: string;
  floor: number;
  issues: unknown[];
  pulls: CfPull[];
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
}

export interface CfQa {
  repoId: string;
  prNumber: number;
  status: 'queued' | 'testing' | 'passed' | 'failed' | 'fixing' | 'needs-human';
  devAgentId: string | null;
  updatedAt: number;
}

export interface CfHireRequest {
  id: string;
  status?: string;
}

export interface CfSnapshot {
  demo: boolean;
  repos: CfRepo[];
  agents: CfAgent[];
  qa: CfQa[];
  requests: CfHireRequest[];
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
  | { type: string; [k: string]: unknown };
