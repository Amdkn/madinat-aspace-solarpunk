// Each agent's terminal lines, as Cubefarm streams them (shared/types.ts LogLine, shared/watch.ts), plus the few
// live fields its screens need (current tool, start time). Cubefarm only sends full lines for the floor a tab
// says it is on — the office renders what you look at — so the desks near the player ask for their floor.
import { create } from 'zustand';

export type LogKind = 'text' | 'tool' | 'result' | 'system' | 'error' | 'manager' | 'done' | 'thinking';
export interface LogLine {
  id: number;
  t: number;
  kind: LogKind;
  text: string;
  tool?: string;
}
export interface AgentLive {
  currentTool: string | null;
  startedAt: number | null;
}

interface LogsState {
  logs: Record<string, LogLine[]>;
  live: Record<string, AgentLive>;
}

export const useAgentLogs = create<LogsState>(() => ({ logs: {}, live: {} }));

const MAX_LINES = 200;

/** Fold a Cubefarm `logs` event: a catch-up replaces an agent's lines, otherwise new lines are appended. */
export function foldLogs(tails: Record<string, LogLine[]>, catchUp = false): void {
  useAgentLogs.setState((s) => {
    const logs = { ...s.logs };
    for (const [id, lines] of Object.entries(tails)) {
      const before = catchUp ? [] : (logs[id] ?? []);
      const seen = new Set(before.map((l) => l.id));
      const merged = [...before, ...lines.filter((l) => !seen.has(l.id))];
      logs[id] = merged.length > MAX_LINES ? merged.slice(-MAX_LINES) : merged;
    }
    return { logs };
  });
}

/** Keep the fields the screens animate with (current tool, start time) from agent snapshots and patches. */
export function foldLive(agents: { id: string; currentTool?: string | null; startedAt?: number | null }[]): void {
  useAgentLogs.setState((s) => {
    const live = { ...s.live };
    for (const a of agents) {
      const cur = live[a.id] ?? { currentTool: null, startedAt: null };
      live[a.id] = {
        currentTool: a.currentTool !== undefined ? a.currentTool : cur.currentTool,
        startedAt: a.startedAt !== undefined ? a.startedAt : cur.startedAt,
      };
    }
    return { live };
  });
}

// ---- which floor's lines we ask for -------------------------------------------------------------------------
let sender: ((floor: number) => void) | null = null;
let watched = -1;

/** Called by the Cubefarm adapter when its socket opens; null when it closes. */
export function setWatchSender(fn: ((floor: number) => void) | null): void {
  sender = fn;
  if (fn && watched >= 0) fn(watched);
}

/** Ask Cubefarm for every line of `floor` (the desks you stand among) and the latest line of everyone else. */
export function watchFloor(floor: number): void {
  if (floor === watched) return;
  watched = floor;
  sender?.(floor);
}
