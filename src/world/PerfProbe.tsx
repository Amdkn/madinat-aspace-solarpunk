// ?perf — frame rate, frame time, draw calls and triangles, measured on the player's own machine
// (ported from madinat-aspace-ultimate, ADR-010 there). Renders nothing unless ?perf is in the URL.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

export const PERF_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).has('perf');

export function PerfProbe() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    // Exposed for scripts/perf-scan.mjs (diagnosis only).
    Object.assign(window as object, { __scene: scene, __camera: camera, __gl: gl });
  }, [scene, camera, gl]);
  const acc = useRef({ t: 0, n: 0 });
  const el = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:99999;background:rgba(20,27,35,.85);color:#a7f3d0;font:12px ui-monospace,monospace;padding:5px 10px;border-radius:6px;pointer-events:none';
    document.body.appendChild(d);
    el.current = d;
    // Post-processing renders several passes per frame: count all of them, not just the last one.
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
      d.remove();
    };
  }, [gl]);
  const last = useRef({ calls: 0, tris: 0 });
  useFrame((_, dt) => {
    // Runs before this frame's render: what info holds now is the whole previous frame.
    last.current = { calls: gl.info.render.calls, tris: gl.info.render.triangles ?? 0 };
    gl.info.reset();
    const a = acc.current;
    a.t += dt;
    a.n += 1;
    if (a.t < 1 || !el.current) return;
    const { calls, tris: triangles } = last.current;
    const fps = Math.round(a.n / a.t);
    const perf = { fps, ms: Math.round((a.t / a.n) * 10000) / 10, calls, tris: triangles || 0, ratio: gl.getPixelRatio() };
    (window as unknown as { __perf: typeof perf }).__perf = perf;
    el.current.textContent = `${perf.fps} i/s · ${perf.ms} ms · ${calls} appels · ${((triangles || 0) / 1000).toFixed(0)} k tri · ×${perf.ratio.toFixed(2)}`;
    a.t = 0;
    a.n = 0;
  });
  return null;
}
