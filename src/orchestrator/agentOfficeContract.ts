// The subset of Agent Office's wire protocol (src/shared/protocol*.ts in AgentSystemLabs/agent-office, MIT) that
// Madinat reads. Copied by hand, not imported: ADR-001 keeps the reference repo untouched.
export type AoWorkerStatus = 'starting' | 'idle' | 'working' | 'needs_input' | 'done' | 'exited' | 'offline';

export interface AoWorker {
  id: string;
  kind: 'agent' | 'shell';
  provider?: string;
  model?: string;
  deskId: string;
  name: string;
  color: string;
  status: AoWorkerStatus;
  waitingSince?: number;
  createdAt: number;
  prompt?: string;
  pr?: { number: number; url: string };
  title?: string;
  activity?: string;
  task?: { name: string; summary: string };
  usage?: { cost?: number; costKnown?: boolean; model?: string };
  lost?: unknown;
}

export interface AoFloorInfo {
  id: string;
  name: string;
  repo?: string;
  dir: string;
  branch?: string;
  workers: number;
  busy: number;
  waiting?: number;
}

export interface AoGhIssue {
  number: number;
  title: string;
  url?: string;
  labels?: { name: string }[] | string[];
  assignees?: unknown[];
}
export interface AoGhPull {
  number: number;
  title: string;
  url?: string;
  state?: string;
  isDraft?: boolean;
  headRefName?: string;
}
export interface AoGhState<T> {
  items: T[];
  error?: string;
}

/** The floor you stand on, as `welcome` and `floor.enter` carry it. */
export interface AoFloorView {
  floor: string | null;
  workers: AoWorker[];
  issues: AoGhState<AoGhIssue>;
  pulls: AoGhState<AoGhPull>;
}

export type AoServerMsg =
  | ({ t: 'welcome'; you: string; floors: AoFloorInfo[]; version: string; chat?: { name: string; text: string; at: number }[] } & AoFloorView)
  | ({ t: 'floor.enter' } & AoFloorView)
  | { t: 'floors'; floors: AoFloorInfo[] }
  | { t: 'worker.update'; worker: AoWorker }
  | { t: 'worker.remove'; workerId: string }
  | { t: 'gh.issues'; state: AoGhState<AoGhIssue> }
  | { t: 'gh.pulls'; state: AoGhState<AoGhPull> }
  | { t: 'term.snapshot'; workerId: string; data: string; cols: number; rows: number }
  | { t: 'term.data'; workerId: string; data: string }
  | { t: string; [k: string]: unknown };
