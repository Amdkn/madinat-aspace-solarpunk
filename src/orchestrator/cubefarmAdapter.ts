// The Cubefarm adapter: one websocket to a Cubefarm office's /ws, folded through the pure mapper, with reconnect.
// Read-only for now (P0): commands (assign, merge, hire) go through Cubefarm's REST in P1.
import type { CfServerEvent } from './cubefarmContract.ts';
import { applyCfEvent, emptyCfState, toSnapshot } from './cubefarmMapper.ts';
import type { OrchestratorPort } from './port.ts';

export function cubefarmAdapter(wsUrl: string): OrchestratorPort {
  return {
    source: 'cubefarm',
    connect(onSnapshot, onState) {
      let ws: WebSocket | null = null;
      let stopped = false;
      let retry: ReturnType<typeof setTimeout> | null = null;
      let flush: ReturnType<typeof setTimeout> | null = null;
      let delay = 1000;
      const st = emptyCfState();
      // Cubefarm batches on a 250 ms tick; redraw at most as often.
      const schedule = () => {
        if (flush) return;
        flush = setTimeout(() => {
          flush = null;
          onSnapshot(toSnapshot(st));
        }, 250);
      };
      const open = () => {
        onState('connecting', wsUrl);
        ws = new WebSocket(wsUrl);
        ws.onmessage = (m) => {
          let ev: CfServerEvent;
          try {
            ev = JSON.parse(String(m.data));
          } catch {
            return;
          }
          if (ev.type === 'snapshot') {
            applyCfEvent(st, ev);
            delay = 1000;
            onState('live', wsUrl);
            onSnapshot(toSnapshot(st));
          } else if (applyCfEvent(st, ev)) schedule();
        };
        ws.onerror = () => onState('error', `Impossible de joindre ${wsUrl}`);
        ws.onclose = () => {
          if (stopped) return;
          onState('connecting', `reconnexion dans ${Math.round(delay / 1000)} s`);
          retry = setTimeout(open, delay);
          delay = Math.min(delay * 2, 30_000);
        };
      };
      open();
      return () => {
        stopped = true;
        if (retry) clearTimeout(retry);
        if (flush) clearTimeout(flush);
        ws?.close();
      };
    },
  };
}
