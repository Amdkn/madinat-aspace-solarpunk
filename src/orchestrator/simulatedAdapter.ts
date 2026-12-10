// The simulated adapter: Madinat's built-in ontology, labelled as such (badge SIMULÉ). It is what runs when no
// orchestrator is configured, so the world always has something to show, and never pretends it is real.
import { SOLAR_DEPARTMENTS } from '../data/madinatOntology.ts';
import type { MadinatAgent, OrchestratorPort, OrchestratorSnapshot } from './port.ts';

export function simulatedSnapshot(now = Date.now()): OrchestratorSnapshot {
  const depts = [...SOLAR_DEPARTMENTS].sort((a, b) => a.sectorIndex - b.sectorIndex);
  const agents: MadinatAgent[] = depts.flatMap((d) =>
    d.streams.map((st) => ({
      id: st.id,
      name: st.agentName,
      role: 'agent' as const,
      floor: d.sectorIndex + 1,
      status: st.statusLabel,
      task: st.task,
      prNumber: null,
      prUrl: null,
      costUsd: 0,
      cloud: false,
      repoId: d.appSlug,
      issueNumber: null,
      terminal: false,
      cli: '',
      model: '',
      waiting: st.needsHuman ? { reason: 'qa-needs-human' as const, since: d.sectorIndex } : null,
    })),
  );
  return {
    source: 'simulated',
    demo: true,
    floors: depts.map((d) => ({
      floor: d.sectorIndex + 1,
      repoId: d.appSlug,
      description: d.name,
      url: '',
      openIssues: 0,
      openPulls: 0,
      autoAssign: false,
      autoMerge: false,
      mission: d.name,
      issues: [],
      pulls: [],
      preview: null,
    })),
    agents,
    pendingHires: 0,
    hireRequests: [],
    messages: [],
    updatedAt: now,
  };
}

export const simulatedAdapter: OrchestratorPort = {
  source: 'simulated',
  connect(onSnapshot, onState) {
    onSnapshot(simulatedSnapshot());
    onState('live');
    return () => {};
  },
};
