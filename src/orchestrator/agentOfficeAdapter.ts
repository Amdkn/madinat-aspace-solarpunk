// The Agent Office adapter (ADR-001, #2). The browser can't open Agent Office's /ws itself (it wants a session of
// its own origin), so it reads the gateway's mirror: GET /api/ao/snapshot, already in Madinat's language.
import type { OrchestratorPort, OrchestratorSnapshot } from './port.ts';

export function agentOfficeAdapter(everyMs = 1000): OrchestratorPort {
  return {
    source: 'agentOffice',
    connect(onSnapshot, onState) {
      let stopped = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const tick = async () => {
        try {
          const r = await fetch('/api/ao/snapshot', { credentials: 'same-origin' });
          const body = (await r.json()) as { live?: boolean; snapshot?: OrchestratorSnapshot; error?: string };
          if (!r.ok || !body.snapshot) onState('error', body.error ?? `${r.status}`);
          else {
            onState(body.live ? 'live' : 'connecting', 'Agent Office');
            if (body.live) onSnapshot(body.snapshot);
          }
        } catch (e) {
          onState('error', String(e));
        }
        if (!stopped) timer = setTimeout(tick, everyMs);
      };
      onState('connecting', 'Agent Office');
      void tick();
      return () => {
        stopped = true;
        if (timer) clearTimeout(timer);
      };
    },
  };
}
