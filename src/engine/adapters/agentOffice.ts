// LIVE adapter for an Agent Office (AgentSystemLabs/agent-office, MIT), read-only (ADR-009).
// Agent Office's /ws wants a signed-in session, so the browser cannot open it: the game's own Vite server keeps one
// signed-in connection (src/server/agentOfficeMirror.ts) and serves the folded state at /agentoffice/snapshot.
// This file is the pure half: the protocol subset Madinat reads, the fold, and the translation to the city.
// Contract copied by hand from src/shared/protocol*.ts @852e2ab and checked by scripts/contract-agent-office.mjs.

import { PAVILION_BY_ID, type PavilionId } from '../ontology';
import type { LiveAgent, LiveItem, WorkStatus } from '../sim';
import { FLOOR_TO_PAVILION } from './cubefarm';

export type AoStatus = 'starting' | 'idle' | 'working' | 'needs_input' | 'done' | 'exited' | 'offline' | string;

export interface AoWorker {
  id: string;
  kind: 'agent' | 'shell' | string;
  deskId: string;
  name: string;
  status: AoStatus;
  provider?: string;
  title?: string;
  activity?: string;
  task?: { name?: string; summary?: string };
  pr?: { number: number; url: string };
}
export interface AoFloor { id: string; name: string; repo?: string; workers?: number; busy?: number }
export interface AoIssue { number: number; title: string; url?: string; assignees?: unknown[] }
export interface AoPull { number: number; title: string; url?: string; state?: string; isDraft?: boolean }
export type AoMsg = { t: string; [k: string]: unknown };

export interface AoState {
  version: string | null;
  floors: AoFloor[];
  /** The floor the mirror stands on (Agent Office streams workers and boards of one floor at a time). */
  here: string | null;
  workers: Map<string, AoWorker>;
  issues: AoIssue[];
  pulls: AoPull[];
}

export const emptyAoState = (): AoState => ({ version: null, floors: [], here: null, workers: new Map(), issues: [], pulls: [] });

const items = <T>(v: unknown): T[] => ((v as { items?: T[] } | undefined)?.items ?? []);

/** Fold one frame. Returns false for frames the city ignores (voice, decor, dog, jukebox…). */
export function applyAoMsg(st: AoState, m: AoMsg): boolean {
  switch (m.t) {
    case 'welcome':
    case 'floor.enter':
      if (m.t === 'welcome') {
        st.version = (m.version as string) ?? null;
        st.floors = (m.floors as AoFloor[]) ?? [];
      }
      st.here = (m.floor as string | null) ?? st.here;
      st.workers = new Map(((m.workers as AoWorker[]) ?? []).map((w) => [w.id, w]));
      st.issues = items<AoIssue>(m.issues);
      st.pulls = items<AoPull>(m.pulls);
      return true;
    case 'floors':
      st.floors = (m.floors as AoFloor[]) ?? [];
      if (!st.here && st.floors[0]) st.here = st.floors[0].id;
      return true;
    case 'worker.update': {
      const w = m.worker as AoWorker;
      st.workers.set(w.id, w);
      return true;
    }
    case 'worker.remove':
      st.workers.delete(m.workerId as string);
      return true;
    case 'gh.issues':
      st.issues = items<AoIssue>(m.state);
      return true;
    case 'gh.pulls':
      st.pulls = items<AoPull>(m.state);
      return true;
    default:
      return false;
  }
}

/** Agent Office floor (in its own order) → pavilion, same order as Cubefarm's floors. */
export function aoPavilion(st: AoState, floorId: string | null): PavilionId | null {
  const i = st.floors.findIndex((f) => f.id === floorId);
  return i >= 0 && i < FLOOR_TO_PAVILION.length ? FLOOR_TO_PAVILION[i] : null;
}

export function aoToCity(st: AoState): { items: LiveItem[]; roster: LiveAgent[] } {
  const pavilion = aoPavilion(st, st.here);
  if (!pavilion) return { items: [], roster: [] };
  const floor = st.floors.find((f) => f.id === st.here);
  const tag = floor?.repo ?? floor?.name ?? 'ao';
  const kind = PAVILION_BY_ID[pavilion].produces;
  const prOfWorker = new Set([...st.workers.values()].map((w) => w.pr?.number).filter((n): n is number => typeof n === 'number'));
  const out: LiveItem[] = [];
  for (const i of st.issues) {
    out.push({ id: `ao:${tag}#${i.number}`, kind, title: `Issue #${i.number} — ${i.title}`, pavilion, status: (i.assignees?.length ?? 0) > 0 ? 'in_progress' : 'backlog', assignee: null, source: 'live', url: i.url });
  }
  for (const p of st.pulls) {
    const state = (p.state ?? 'OPEN').toUpperCase();
    const status: WorkStatus = state === 'MERGED' ? 'merged' : state === 'CLOSED' ? 'partial' : 'review';
    out.push({ id: `ao:${tag}!${p.number}`, kind, title: `PR #${p.number} — ${p.title}${prOfWorker.has(p.number) ? ' · ouverte depuis un bureau' : ''}`, pavilion, status, assignee: null, source: 'live', url: p.url });
  }
  const roster: LiveAgent[] = [...st.workers.values()].map((w) => ({
    id: `ao:${w.id}`,
    name: w.name,
    pavilion,
    status: w.status === 'working' ? 'working' : w.status,
    task: w.task?.name ?? w.title ?? w.activity ?? (w.kind === 'shell' ? 'terminal partagé' : ''),
    waiting: w.status === 'needs_input',
    origin: 'agentoffice',
  }));
  return { items: out, roster };
}
