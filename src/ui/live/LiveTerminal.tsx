// An agent's real terminal (S1.1, F-10): xterm.js on the orchestrator's /ws/term, through the gateway. What the
// founder types goes to the running CLI; Esc stays with the terminal while it has focus.
import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { gatewayWs } from '../../orchestrator/useOrchestrator';
import { termPath } from '../../orchestrator/commands';

type TermMsg = { t: 'snapshot'; data: string; cols: number; rows: number; live: boolean } | { t: 'data'; data: string } | { t: 'size'; cols: number; rows: number } | { t: 'live'; live: boolean };

export const LiveTerminal: React.FC<{ agentId: string; height?: number; readOnly?: boolean; onState?: (s: 'connecting' | 'live' | 'idle' | 'closed') => void }> = ({ agentId, height = 340, readOnly = false, onState }) => {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'connecting' | 'live' | 'idle' | 'closed'>('connecting');
  useEffect(() => { onState?.(state); }, [state, onState]);

  useEffect(() => {
    if (!host.current) return;
    const term = new Terminal({
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: 12,
      cursorBlink: !readOnly,
      disableStdin: readOnly,
      convertEol: false,
      theme: { background: '#050811', foreground: '#e2e8f0', cursor: '#fbbf24' },
      scrollback: 4000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current);
    try {
      fit.fit();
    } catch {
      /* not laid out yet */
    }
    const ws = new WebSocket(gatewayWs(termPath(agentId)));
    const sendSize = () => {
      if (ws.readyState === WebSocket.OPEN && !readOnly) ws.send(JSON.stringify({ t: 'resize', cols: term.cols, rows: term.rows }));
    };
    ws.onopen = sendSize;
    ws.onmessage = (ev) => {
      let m: TermMsg;
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      if (m.t === 'snapshot') {
        term.reset();
        term.write(m.data);
        setState(m.live ? 'live' : 'idle');
      } else if (m.t === 'data') term.write(m.data);
      else if (m.t === 'live') setState(m.live ? 'live' : 'idle');
    };
    ws.onclose = () => setState('closed');
    const input = term.onData((data) => {
      if (!readOnly && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'input', data }));
    });
    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
        sendSize();
      } catch {
        /* detached */
      }
    });
    ro.observe(host.current);
    // Keys typed in the terminal belong to the agent, not to the 3D world's shortcuts.
    const stopKeys = (e: KeyboardEvent) => e.stopPropagation();
    const el = host.current;
    el.addEventListener('keydown', stopKeys);
    return () => {
      el.removeEventListener('keydown', stopKeys);
      ro.disconnect();
      input.dispose();
      ws.close();
      term.dispose();
    };
  }, [agentId, readOnly]);

  return (
    <div style={{ position: 'relative' }}>
      <div
        data-testid="live-terminal"
        data-state={state}
        ref={host}
        style={{ height, background: '#050811', borderRadius: 10, padding: 6, border: '1px solid rgba(56,189,248,0.3)' }}
      />
      <span
        style={{
          position: 'absolute',
          top: 8,
          right: 12,
          fontSize: 10,
          fontWeight: 800,
          color: state === 'live' ? '#34d399' : state === 'closed' ? '#f87171' : '#94a3b8',
          pointerEvents: 'none',
        }}
      >
        ● {state === 'live' ? 'CLI EN COURS' : state === 'idle' ? 'AU PROMPT' : state === 'closed' ? 'DÉCONNECTÉ' : 'CONNEXION'}
      </span>
    </div>
  );
};
