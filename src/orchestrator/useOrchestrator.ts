// Which orchestrator Madinat reads, and its latest snapshot. Choose with ?orchestrator=cubefarm|agentOffice (&cubefarm=<ws url>), or
// VITE_ORCHESTRATOR / VITE_CUBEFARM_WS at build time. Without one, the simulated adapter runs (badge SIMULÉ).
import { create } from 'zustand';
import { SOLAR_DEPARTMENTS, type DepartmentStream, type SolarDepartment } from '../data/madinatOntology.ts';
import { agentOfficeAdapter } from './agentOfficeAdapter.ts';
import { cubefarmAdapter } from './cubefarmAdapter.ts';
import type { ConnectionState, MadinatAgent, OrchestratorPort, OrchestratorSnapshot, OrchestratorSource } from './port.ts';
import { simulatedAdapter } from './simulatedAdapter.ts';

interface OrchestratorState {
  source: OrchestratorSource;
  connection: ConnectionState;
  detail: string | null;
  snapshot: OrchestratorSnapshot | null;
}

export const useOrchestrator = create<OrchestratorState>(() => ({
  source: 'simulated',
  connection: 'offline',
  detail: null,
  snapshot: null,
}));

/** What the Madinat gateway (gateway/server.mjs) says it serves; absent on a static host (Vercel): simulated. */
export interface GatewayConfig {
  orchestrator: 'simulated' | 'cubefarm' | 'agentOffice';
  demo: boolean;
  bethQuietHours: [number, number];
  bethQuietNow?: boolean;
  timeZone?: string;
  auth?: boolean;
  signedIn?: boolean;
  agentOffice?: boolean;
  features: string[];
}

export const useGateway = create<{ config: GatewayConfig | null }>(() => ({ config: null }));

/** Same-origin path of the gateway's Cubefarm proxy, as a websocket URL. */
export function gatewayWs(path: string): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${path}`;
}

async function pickAdapter(): Promise<OrchestratorPort> {
  const q = new URLSearchParams(window.location.search);
  const env = import.meta.env as Record<string, string | undefined>;
  let config: GatewayConfig | null = null;
  try {
    const r = await fetch('/api/config', { credentials: 'same-origin' });
    if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) config = (await r.json()) as GatewayConfig;
  } catch {
    config = null;
  }
  useGateway.setState({ config });
  const kind = q.get('orchestrator') ?? config?.orchestrator ?? env.VITE_ORCHESTRATOR ?? 'simulated';
  if (kind === 'cubefarm') {
    const url = q.get('cubefarm') ?? env.VITE_CUBEFARM_WS ?? gatewayWs('/cf/ws');
    return cubefarmAdapter(url);
  }
  if (kind === 'agentOffice') return agentOfficeAdapter();
  return simulatedAdapter;
}

let stop: (() => void) | null = null;

/** Starts the configured adapter (main.tsx). */
export async function startOrchestrator(given?: OrchestratorPort): Promise<void> {
  const port = given ?? (await pickAdapter());
  stop?.();
  useOrchestrator.setState({ source: port.source, connection: 'connecting', snapshot: null });
  stop = port.connect(
    (snapshot) => useOrchestrator.setState({ snapshot }),
    (connection, detail) => useOrchestrator.setState({ connection, detail: detail ?? null }),
  );
}

/** Floor n of the orchestrator is the pavillon of sector n-1 (8 pavillons ↔ 8 floors, F-04). */
export function deptForFloor(floor: number): SolarDepartment | null {
  return SOLAR_DEPARTMENTS.find((d) => d.sectorIndex === floor - 1) ?? null;
}

export function floorForDept(dept: SolarDepartment): number {
  return dept.sectorIndex + 1;
}

const WAIT_LABEL: Record<NonNullable<MadinatAgent['waiting']>['reason'], string> = {
  'pr-ready': 'PR PRÊTE À MERGER',
  'qa-needs-human': 'QA : DÉCISION HUMAINE',
  error: 'EN ERREUR',
  'sign-in': 'CONNEXION REQUISE',
  'hire-request': 'EMBAUCHE À VALIDER',
  'needs-input': 'QUESTION POUR TOI',
};

export function agentToStream(a: MadinatAgent): DepartmentStream {
  return {
    id: a.id,
    agentName: `${a.name}${a.cloud ? ' ☁' : ''}`,
    role: a.role === 'ceo' ? 'CEO' : a.cloud ? 'Agent cloud' : 'Agent',
    task: a.task,
    statusLabel: a.waiting ? WAIT_LABEL[a.waiting.reason] : a.status.toUpperCase(),
    needsHuman: !!a.waiting,
  };
}

/** The streams a pavillon shows: its floor's real agents when an orchestrator is live, else the simulated ones. */
export function useDeptStreams(dept: SolarDepartment): { streams: DepartmentStream[]; live: boolean } {
  const snap = useOrchestrator((s) => s.snapshot);
  if (!snap || snap.source === 'simulated') return { streams: dept.streams, live: false };
  const floor = floorForDept(dept);
  return { streams: snap.agents.filter((a) => a.floor === floor).map(agentToStream), live: true };
}

export { waitingAgents as waitingAgentsOf } from './port.ts';
