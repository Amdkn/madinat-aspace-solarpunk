// The portfolio district (S2.1, F-20) and agent traffic (S2.3, F-22).
// One tower per LD01 company on the Ring 4 roof, in the founder's order, its facade drawn from /api/portfolio:
// height grows with merges, the beacon pulses while its agents work and turns amber when one waits for you.
// Courier pods ferry each working agent's output from its pavilion (Ring 2) to its company's tower; agents on a
// cloud box fly as eVTOL drones. Without the gateway nothing is drawn: the city never shows an invented company.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { MADINAT_FONT } from '../data/fonts';
import { deptForFloor, useOrchestrator } from '../orchestrator/useOrchestrator';
import { type PortfolioCompany, usePortfolio } from '../orchestrator/useGatewayData';
import type { MadinatAgent } from '../orchestrator/port';
import { WORLD_LAYOUT } from './worldLayout';

const TOWER_R = (WORLD_LAYOUT.RING4.innerMaxR + WORLD_LAYOUT.RING4.outerMinR) / 2; // 161.2
const ROOF_Y = WORLD_LAYOUT.RING4.roofY;
const PAVILION_R = WORLD_LAYOUT.RING2.centerR;

/** Same convention as the pavilions: a group rotated by +angle around Y puts +X at (cos a, 0, -sin a). */
const polar = (deg: number, r: number, y = 0) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * r, y, -Math.sin(a) * r);
};

const towerHeight = (c: PortfolioCompany) => 16 + Math.min(30, c.merges * 1.6 + c.openPulls * 1.2 + c.agents * 0.8);

function drawFacade(canvas: HTMLCanvasElement, c: PortfolioCompany, demo: boolean) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const W = canvas.width;
  const H = canvas.height;
  g.fillStyle = '#0b1220';
  g.fillRect(0, 0, W, H);
  // window grid lit by activity
  const lit = Math.min(1, 0.15 + c.working * 0.18 + c.openPulls * 0.08);
  for (let y = 150; y < H - 20; y += 26) {
    for (let x = 18; x < W - 18; x += 24) {
      const on = ((x * 7 + y * 13) % 100) / 100 < lit;
      g.fillStyle = on ? c.color : 'rgba(148,163,184,0.12)';
      g.globalAlpha = on ? 0.55 : 1;
      g.fillRect(x, y, 14, 16);
    }
  }
  g.globalAlpha = 1;
  g.fillStyle = c.color;
  g.fillRect(0, 0, W, 8);
  g.font = 'bold 30px sans-serif';
  g.fillStyle = '#f8fafc';
  g.fillText(`${c.order}. ${c.name}`.slice(0, 24), 16, 46);
  g.font = 'bold 20px sans-serif';
  g.fillStyle = '#94a3b8';
  g.fillText(`${c.id} · ${c.domain}${demo ? ' · démo' : ''}`, 16, 76);
  g.fillStyle = '#e2e8f0';
  g.fillText(c.live ? `étages ${c.floors.join(', ')} · ${c.working}/${c.agents} agents` : 'pas encore d’étage', 16, 106);
  g.fillText(`${c.openIssues} issues · ${c.openPulls} PR · ${c.merges} merges`, 16, 132);
}

const CompanyTower: React.FC<{ c: PortfolioCompany; demo: boolean }> = ({ c, demo }) => {
  const h = towerHeight(c);
  const pos = useMemo(() => polar(c.angleDeg, TOWER_R, ROOF_Y), [c.angleDeg]);
  const rotY = (c.angleDeg * Math.PI) / 180 + Math.PI / 2; // facade faces the city centre
  const canvas = useMemo(() => {
    const el = document.createElement('canvas');
    el.width = 512;
    el.height = 1024;
    return el;
  }, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [canvas]);
  useEffect(() => {
    drawFacade(canvas, c, demo);
    tex.needsUpdate = true;
  }, [canvas, tex, c, demo]);
  useEffect(() => () => tex.dispose(), [tex]);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  const tone = c.waiting > 0 ? '#f59e0b' : c.color;
  useFrame(({ clock }) => {
    if (!beacon.current) return;
    const pulse = c.working > 0 || c.waiting > 0 ? 1.6 + Math.sin(clock.elapsedTime * (c.waiting ? 6 : 2.4)) * 1.2 : 0.5;
    beacon.current.emissiveIntensity = pulse;
  });
  return (
    <group position={pos} rotation={[0, rotY, 0]} userData={{ portfolioTower: c.id }}>
      {/* plinth */}
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[6.4, 7, 1.2, 8]} />
        <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.5} />
      </mesh>
      {/* shaft: the facade texture on the side facing the centre */}
      <mesh position={[0, 1.2 + h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[7.2, h, 7.2]} />
        <meshStandardMaterial attach="material-0" color="#0f172a" metalness={0.5} roughness={0.35} />
        <meshStandardMaterial attach="material-1" color="#0f172a" metalness={0.5} roughness={0.35} />
        <meshStandardMaterial attach="material-2" color="#0f172a" />
        <meshStandardMaterial attach="material-3" color="#0f172a" />
        <meshStandardMaterial attach="material-4" map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.55} toneMapped={false} />
        <meshStandardMaterial attach="material-5" map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.55} toneMapped={false} />
      </mesh>
      {/* living roof + beacon */}
      <mesh position={[0, 1.2 + h + 0.25, 0]} receiveShadow>
        <boxGeometry args={[7.6, 0.5, 7.6]} />
        <meshStandardMaterial color="#3f6212" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.2 + h + 2.4, 0]}>
        <sphereGeometry args={[1.1, 20, 14]} />
        <meshStandardMaterial ref={beacon} color={tone} emissive={tone} emissiveIntensity={1} toneMapped={false} />
      </mesh>
      <Text font={MADINAT_FONT} position={[0, 1.2 + h + 5, 0]} fontSize={2.1} color="#f8fafc" outlineWidth={0.08} outlineColor="#020617" anchorX="center">
        {c.name}
      </Text>
      {c.waiting > 0 && (
        <Text font={MADINAT_FONT} position={[0, 1.2 + h + 7.4, 0]} fontSize={1.5} color="#fde047" outlineWidth={0.06} outlineColor="#020617" anchorX="center">
          {`🙋 ${c.waiting} t’attend${c.waiting > 1 ? 'ent' : ''}`}
        </Text>
      )}
    </group>
  );
};

interface Route {
  id: string;
  from: THREE.Vector3;
  to: THREE.Vector3;
  color: string;
  cloud: boolean;
  phase: number;
}

const AgentTraffic: React.FC<{ companies: PortfolioCompany[] }> = ({ companies }) => {
  const agents = useOrchestrator((s) => s.snapshot?.agents ?? null);
  const routes = useMemo<Route[]>(() => {
    if (!agents) return [];
    const out: Route[] = [];
    agents
      .filter((a: MadinatAgent) => a.role === 'agent' && a.floor != null && a.status === 'working')
      .forEach((a, i) => {
        const dept = deptForFloor(a.floor!);
        const company = companies.find((c) => c.repos.includes(a.repoId));
        if (!dept || !company) return;
        out.push({
          id: a.id,
          from: polar(dept.angleDeg, PAVILION_R, a.cloud ? 24 : 12.4),
          to: polar(company.angleDeg, TOWER_R, a.cloud ? 30 : ROOF_Y + 3),
          color: company.color,
          cloud: a.cloud,
          phase: (i * 0.37) % 1,
        });
      });
    return out;
  }, [agents, companies]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    routes.forEach((r, i) => {
      const g = refs.current[i];
      if (!g) return;
      const period = r.cloud ? 9 : 14;
      const t = ((clock.elapsedTime / period + r.phase) % 1) * 2;
      const k = t < 1 ? t : 2 - t; // there and back
      const e = k * k * (3 - 2 * k);
      tmp.lerpVectors(r.from, r.to, e);
      tmp.y += Math.sin(e * Math.PI) * (r.cloud ? 14 : 5);
      g.position.copy(tmp);
      g.lookAt(t < 1 ? r.to : r.from);
      if (r.cloud) g.children.forEach((ch, j) => j > 0 && (ch.rotation.y = clock.elapsedTime * 30));
    });
  });
  return (
    <group>
      {routes.map((r, i) => (
        <group
          key={r.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          userData={{ agentCourier: r.id, cloud: r.cloud }}
        >
          {r.cloud ? (
            <>
              <mesh castShadow>
                <boxGeometry args={[1.6, 0.5, 2.4]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.6} roughness={0.3} emissive={r.color} emissiveIntensity={0.4} />
              </mesh>
              {[-1, 1].flatMap((sx) =>
                [-1, 1].map((sz) => (
                  <mesh key={`${sx}${sz}`} position={[sx * 1.3, 0.35, sz * 1.3]}>
                    <boxGeometry args={[1.5, 0.05, 0.18]} />
                    <meshStandardMaterial color="#94a3b8" />
                  </mesh>
                )),
              )}
            </>
          ) : (
            <mesh castShadow>
              <capsuleGeometry args={[0.55, 1.4, 6, 12]} />
              <meshStandardMaterial color={r.color} emissive={r.color} emissiveIntensity={0.9} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};

export const PortfolioDistrict: React.FC = () => {
  const [portfolio] = usePortfolio();
  if (!portfolio) return null;
  return (
    <group>
      {portfolio.companies.map((c) => (
        <CompanyTower key={c.id} c={c} demo={portfolio.demo} />
      ))}
      <AgentTraffic companies={portfolio.companies} />
    </group>
  );
};
