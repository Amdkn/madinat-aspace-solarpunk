// Live screen textures (Cubefarm's rules, client/src/world/Desk.tsx useTerminalTexture): repaint only when
// something changed and the player is near; a desk you stand near asks the office for its floor's full lines.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SolarDepartment } from '../../data/madinatOntology';
import { useAgentLogs, watchFloor } from '../../orchestrator/agentLogs.ts';
import { floorForDept, useOrchestrator } from '../../orchestrator/useOrchestrator.ts';
import { boardColumns, drawAgentTerminal, drawBoard, drawVacantScreen } from './cubefarmScreens.ts';

const SCREEN = { px: 896, py: 538 };

function canvasTexture(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas, ctx: canvas.getContext('2d')!, tex };
}

/** An agent's desk monitor: its real terminal when an orchestrator is live, an honest "vacant" screen otherwise. */
export function useAgentScreenTexture(agentId: string, accent: string, anchor: React.RefObject<THREE.Object3D | null>): THREE.CanvasTexture {
  const camera = useThree((s) => s.camera);
  const c = useMemo(() => canvasTexture(SCREEN.px, SCREEN.py), []);
  useEffect(() => () => c.tex.dispose(), [c]);
  const dirty = useRef(true);
  const lastPaint = useRef(0);
  useEffect(() => {
    dirty.current = true;
    const u1 = useAgentLogs.subscribe((s, p) => {
      if (s.logs[agentId] !== p.logs[agentId] || s.live[agentId] !== p.live[agentId]) dirty.current = true;
    });
    const u2 = useOrchestrator.subscribe((s, p) => {
      if (s.snapshot !== p.snapshot) dirty.current = true;
    });
    return () => {
      u1();
      u2();
    };
  }, [agentId]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const now = performance.now();
    const snap = useOrchestrator.getState().snapshot;
    const agent = snap && snap.source !== 'simulated' ? snap.agents.find((a) => a.id === agentId) : undefined;
    const animating = agent && (agent.status === 'working' || agent.status === 'preparing' || agent.status === 'idle');
    if (!dirty.current && !(animating && now - lastPaint.current > 200)) return;
    if (anchor.current) {
      anchor.current.getWorldPosition(tmp);
      const dist = tmp.distanceTo(camera.position);
      if (agent && dist < 14 && agent.floor != null) watchFloor(agent.floor);
      if (dist > 16 && lastPaint.current !== 0) return;
      if (dist > 8 && now - lastPaint.current < 900) return;
    }
    if (now - lastPaint.current < 120) return;
    lastPaint.current = now;
    dirty.current = false;
    if (!agent) drawVacantScreen(c.ctx, SCREEN.px, SCREEN.py, accent);
    else {
      const { logs, live } = useAgentLogs.getState();
      drawAgentTerminal(c.ctx, SCREEN.px, SCREEN.py, agent, logs[agentId] ?? [], live[agentId], now);
    }
    c.tex.needsUpdate = true;
  });
  return c.tex;
}

/** The pavilion's whiteboard: its floor's real issues and PRs in Cubefarm's five columns. */
export function useBoardTexture(dept: SolarDepartment): THREE.CanvasTexture {
  const c = useMemo(() => canvasTexture(1024, 540), []);
  useEffect(() => () => c.tex.dispose(), [c]);
  const snapshot = useOrchestrator((s) => s.snapshot);
  const last = useRef(0);
  useEffect(() => {
    const now = performance.now();
    if (now - last.current < 1000 && last.current !== 0) return;
    last.current = now;
    const live = snapshot && snapshot.source !== 'simulated';
    const floorNo = floorForDept(dept);
    const floor = live ? snapshot!.floors.find((f) => f.floor === floorNo) : undefined;
    const title = floor ? `${floor.repoId} · étage ${floor.floor}` : dept.name;
    drawBoard(c.ctx, 1024, 540, title, dept.color, floor ? boardColumns(floor, snapshot!.agents.filter((a) => a.floor === floorNo)) : null);
    c.tex.needsUpdate = true;
  }, [snapshot, dept, c]);
  return c.tex;
}
