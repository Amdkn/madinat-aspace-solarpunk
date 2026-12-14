// Polling hooks for what the Madinat gateway owns itself (portfolio, scorecard, guards, events, tape).
// Each hook returns null until the gateway answers; without a gateway (static hosting) they stay null and
// the UI shows its SIMULÉ fallback instead of inventing figures.
import { useEffect, useState } from 'react';

export interface PortfolioCompany {
  id: string;
  order: number;
  name: string;
  domain: string;
  offer: string;
  repos: string[];
  color: string;
  angleDeg: number;
  live: boolean;
  floors: number[];
  openIssues: number;
  openPulls: number;
  agents: number;
  working: number;
  waiting: number;
  merges: number;
}
export interface Portfolio {
  demo: boolean;
  companies: PortfolioCompany[];
}
export interface WeekScore {
  week: number;
  label: string;
  from: string;
  to: string;
  execution: number | null;
  tactics: { planned: number; done: number };
  merges: number;
  prsOpened: number;
  qaPassed: number;
  qaFailed: number;
  needsHuman: number;
  hires: number;
  costUsd: number;
  receipts: number;
  held: number;
}
export interface Scorecard {
  current: number;
  week: WeekScore;
  weeks: WeekScore[];
}
export type Harmony = Record<'sante' | 'social' | 'joie' | 'cash', number>;
export interface Guards {
  hold: string | null;
  bethQuiet: boolean;
  quietHours: [number, number];
  timeZone: string;
  harmony: Harmony;
  jerryLow: string[];
  bethPausedFloors: string[];
}
export interface GatewayEvent {
  at: number;
  kind: 'merge' | 'pr-opened' | 'qa-passed' | 'qa-failed' | 'needs-human' | 'hire' | 'cost' | string;
  repo?: string;
  pr?: number;
  title?: string;
  agent?: string;
  usd?: number;
}
export interface Receipt {
  r10: number;
  seq: number;
  at: string;
  actor: string;
  action: string;
  target: string | null;
  source: string | null;
  request: { method: string; path: string; bodySha256: string | null } | null;
  result: { status: number; ok?: boolean; held?: boolean; reason?: string; error?: string | null } | null;
  proof: string | null;
  idem: string | null;
  prev: string | null;
  hash: string;
}
export interface TapeView {
  head: string | null;
  count: number;
  receipts: Receipt[];
}
export interface TapeVerify {
  ok: boolean;
  count: number;
  brokenAt?: number;
  head?: string | null;
}

export async function getJson<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const r = await fetch(path, { credentials: 'same-origin', ...init });
    if (!r.ok) return null;
    const type = r.headers.get('content-type') ?? '';
    if (!type.includes('json')) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

/** Polls `path` every `everyMs` while mounted; `bump` forces a refetch; `failed` = the last call got no answer. */
export function usePoll<T>(path: string | null, everyMs = 5000): [T | null, () => void, boolean] {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    const run = async () => {
      const d = await getJson<T>(path);
      if (!alive) return;
      if (d) setData(d);
      setFailed(!d);
    };
    void run();
    const t = window.setInterval(run, everyMs);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [path, everyMs, tick]);
  return [data, () => setTick((n) => n + 1), failed];
}

/** Client pavilion mode (S5.3, F-52): `?client=OMK` shows only that company's tower and figures. */
export const CLIENT_ID = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('client')?.toUpperCase() ?? null : null;
export const usePortfolio = () => {
  const [data, bump, failed] = usePoll<Portfolio>('/api/portfolio', 5000);
  const shown = data && CLIENT_ID ? { ...data, companies: data.companies.filter((c) => c.id.toUpperCase() === CLIENT_ID) } : data;
  return [shown, bump, failed] as const;
};
export const useScorecard = (week?: number) => usePoll<Scorecard>(`/api/scorecard${week ? `?week=${week}` : ''}`, 8000);
export const useGuards = () => usePoll<Guards>('/api/guards', 6000);
export const useEvents = () => usePoll<{ events: GatewayEvent[] }>('/api/events', 5000);
export const useTape = (limit = 100) => usePoll<TapeView>(`/api/tape?limit=${limit}`, 6000);

export async function putHarmony(h: Partial<Harmony>): Promise<{ harmony: Harmony; jerryLow: string[] } | null> {
  return getJson('/api/harmony', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(h) });
}
export const verifyTape = () => getJson<TapeVerify>('/api/tape/verify');
