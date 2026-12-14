// Composition root: wires the Civilization Engine (domain), the LIVE adapter and the three.js world + HUD.

import * as THREE from 'three';
import './style.css';
import { LANDMARKS, RINGS, angleOf, polar as polarXZ, radiusOf, zoneAt } from './domain/layout';
import { PAVILIONS, type PavilionId } from './domain/ontology';
import { commissionEnclave, createCity, decideOne, deserialize, grantBatchGo, hourOf, dropLive, ingestLive, serialize, tick, type CityState } from './domain/sim';
import { fetchLive, parseRepo } from './adapters/github';
import { connectCubefarm, parseWsUrl } from './adapters/cubefarm';
import { mergePull, messageCeo, parseCfId } from './adapters/cubefarmCommands';
import { buildCity } from './world/city';
import { Actors } from './world/actors';
import { Player, type Input } from './world/player';
import { Sky } from './world/sky';
import { Hud } from './ui/hud';
import { MissionLayer } from './world/missions';
import { PORTALS, buildPortalFrames, buildPortalWorlds, portalPosition, type PortalId } from './world/portals';
import { LIBERTY_HQ, acceptRide, currentRide, rideTarget, updateRide } from './domain/rides';

const SAVE_KEY = 'madinat-ultimate-v2';
const params = new URLSearchParams(location.search);

// Storage can be missing or throw (sandboxed frames, private mode): the city still runs, it just won't persist.
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* not persisted */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const setUrl = (q: string) => { try { history.replaceState(null, '', q || location.pathname); } catch { /* sandboxed */ } };

let state: CityState = (!params.has('fresh') && deserialize(store.get(SAVE_KEY) ?? '')) || createCity(Number(params.get('seed')) || 1447);
if (params.has('hour')) state.minutes = Math.floor(state.minutes / 1440) * 1440 + Number(params.get('hour')) * 60;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app')!.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 2000);
const sky = new Sky(scene);
const city = buildCity();
scene.add(city.root);
const actors = new Actors(city.desks, city.lamps, state.agents.length);
scene.add(actors.group);
const player = new Player();
scene.add(player.group);
const missions = new MissionLayer();
scene.add(missions.group);
const portalFrames = buildPortalFrames();
scene.add(portalFrames);
const worlds = buildPortalWorlds();
let inPortal: PortalId | null = null;

function enterPortal(id: PortalId): void {
  inPortal = id;
  const w = worlds[id];
  w.scene.add(player.avatar);
  player.portalBound = w.bound;
  player.pos.copy(w.spawn);
  player.heading = Math.PI;
  input.yaw = 0;
  document.exitPointerLock?.();
  hud.open(null);
  hud.toast(`${PORTALS.find((p) => p.id === id)!.label} — l'anneau doré derrière vous ramène à Madinat (ou Échap).`);
}

function leavePortal(): void {
  if (!inPortal) return;
  const back = portalPosition(inPortal);
  inPortal = null;
  player.group.add(player.avatar);
  player.portalBound = null;
  player.pos.set(back.x * 1.04, 0, back.z * 1.04);
  hud.toast('Retour à Madinat.');
}

const input: Input = { keys: new Set(), yaw: 0, pitch: 0.22, zoom: 1 };
let architect = false;
let pendingOffer = 'MKT-02';
const ghost = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 12), new THREE.MeshBasicMaterial({ color: '#7fe3d6', wireframe: true }));
ghost.visible = false;
scene.add(ghost);

const hud = new Hud({
  setSpeed: (n) => (state.speed = n),
  decide: (id, ok) => {
    if (!decideOne(state, id, ok)) hud.toast("Plus assez d'attention : faites un GO groupé ou laissez la nuit vous reposer.");
  },
  batchGo: () => {
    const n = grantBatchGo(state);
    hud.toast(n ? `GO groupé : ${n} décisions.` : "Pas assez d'attention (2 pts requis).");
  },
  pickOffer: (id) => {
    pendingOffer = id;
    hud.open(null);
    setArchitect(true);
  },
  loadLive: (raw) => void loadLive(raw),
  connectCubefarm: (raw) => startCubefarm(raw),
  cfMerge: (id) => void cfMerge(id),
  cfMessageCeo: (text) => void cfMessage(text),
  disconnectCubefarm: () => {
    stopCubefarm?.();
    stopCubefarm = null;
    hud.cubefarm = null;
    dropLive(state, 'cubefarm');
  },
  clearLive: () => {
    dropLive(state, 'github');
    hud.liveRepo = null;
    setUrl('');
  },
  exportJournal: () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), journal: state.journal, shipped: state.shipped }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `madinat-journal-jour${Math.floor(state.minutes / 1440) + 1}.json`;
    a.click();
  },
  reset: () => {
    store.del(SAVE_KEY);
    state = createCity(Date.now() % 100000);
    hud.liveRepo = null;
    hud.toast('Nouvelle cité fondée.');
  },
  toggleAutoMerge: () => (state.autoMerge = !state.autoMerge),
});

async function loadLive(raw: string): Promise<void> {
  const repo = parseRepo(raw);
  if (!repo) {
    hud.liveError = 'Format attendu : owner/repo';
    return;
  }
  hud.liveError = null;
  try {
    const items = await fetchLive(repo);
    ingestLive(state, items);
    hud.liveRepo = repo;
    hud.toast(`LIVE : ${items.length} issues/PR de ${repo} réparties sur les pavillons.`);
    setUrl(`?live=${encodeURIComponent(repo)}`);
  } catch (e) {
    hud.liveError = `Lecture impossible : ${(e as Error).message}`;
  }
}
let stopCubefarm: (() => void) | null = null;
const CF_RELAY = '/cubefarm';
function journalLive(text: string, type = 'cubefarm'): void {
  state.journal.push({ at: state.minutes, type, text, source: 'live' });
}
async function cfMerge(id: string): Promise<void> {
  const t = parseCfId(id);
  if (!t || t.kind !== 'pull' || !hud.cubefarm?.canWrite) return;
  hud.toast(`Merge de ${t.repo} PR #${t.number} demandé à Cubefarm…`);
  const r = await mergePull(CF_RELAY, t);
  if (r.ok) {
    gongStrike = 2.5;
    journalLive(`Gong d'Or LIVE — PR #${t.number} mergée dans ${t.repo} (Cubefarm : ${r.detail}).`, 'gong');
    hud.toast(`Gong d'Or : PR #${t.number} mergée (réponse Cubefarm ${r.detail.split(' ')[0]}).`);
  } else {
    journalLive(`Merge refusé — ${t.repo} PR #${t.number} : ${r.detail}`);
    hud.toast(`Merge refusé par Cubefarm : ${r.detail}`);
  }
}
async function cfMessage(text: string): Promise<void> {
  if (!text.trim() || !hud.cubefarm?.canWrite) return;
  const r = await messageCeo(CF_RELAY, text);
  journalLive(r.ok ? `Message au CEO Cubefarm : « ${text.slice(0, 120)} »` : `Message au CEO refusé : ${r.detail}`);
  hud.toast(r.ok ? 'Message remis au CEO de Cubefarm.' : `Message refusé : ${r.detail}`);
}

function startCubefarm(raw: string): void {
  // "proxy" = same-origin relay of the dev/preview server: reading AND writing (ADR-008).
  const viaRelay = raw.trim() === 'proxy';
  const url = viaRelay ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${CF_RELAY}/ws` : parseWsUrl(raw);
  if (!url) {
    hud.cubefarm = { url: raw, state: 'error', detail: 'URL attendue : proxy, ou ws://hôte:port/ws', demo: false, canWrite: false };
    return;
  }
  stopCubefarm?.();
  hud.cubefarm = { url: viaRelay ? 'proxy' : url, state: 'connecting', detail: '', demo: false, canWrite: viaRelay };
  stopCubefarm = connectCubefarm(
    url,
    (c, demo) => {
      ingestLive(state, c.items, 'cubefarm', c.roster);
      if (hud.cubefarm) hud.cubefarm.demo = demo;
    },
    (st, detail) => {
      if (!hud.cubefarm) return;
      if (st === 'live' && hud.cubefarm.state !== 'live') hud.toast(`Cubefarm LIVE : ${url}`);
      hud.cubefarm.state = st;
      hud.cubefarm.detail = detail;
    },
  );
}
const cfParam = params.get('cubefarm');
if (cfParam) startCubefarm(cfParam);

const liveParam = parseRepo(params.get('live'));
if (liveParam) void loadLive(liveParam);

function setArchitect(on: boolean): void {
  architect = on;
  ghost.visible = on;
  document.body.classList.toggle('architect', on);
  if (on) {
    document.exitPointerLock?.();
    hud.toast(`Mode Architecte — ${pendingOffer} : cliquez une parcelle dans la couronne ou la périphérie (B pour quitter).`);
  }
}

// ---------- input ----------
const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
  if (!architect && !hud.panel) Promise.resolve(canvas.requestPointerLock?.()).catch(() => { /* drag with right button instead */ });
});
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === canvas || (e.buttons & 2) !== 0) {
    input.yaw -= e.movementX * 0.0032;
    input.pitch = THREE.MathUtils.clamp(input.pitch + e.movementY * 0.0024, -0.35, 1.2);
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => (input.zoom = THREE.MathUtils.clamp(input.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.5, 4)), { passive: true });

const ray = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const mouse = new THREE.Vector2();
function groundUnderMouse(): THREE.Vector3 | null {
  ray.setFromCamera(mouse, camera);
  const hit = new THREE.Vector3();
  return ray.ray.intersectPlane(groundPlane, hit) ? hit : null;
}
canvas.addEventListener('pointermove', (e) => {
  mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
});
canvas.addEventListener('pointerdown', (e) => {
  if (inPortal) {
    const w = worlds[inPortal];
    if (!w.click) return;
    if (document.pointerLockElement === canvas) mouse.set(0, 0);
    const p = groundUnderMouse();
    if (p) w.click(p, e.button === 2);
    return;
  }
  if (!architect || e.button !== 0) return;
  const p = groundUnderMouse();
  if (!p) return;
  const ok = plotAllowed(p);
  if (!ok) return hud.toast('Parcelle non constructible : choisissez la couronne extérieure ou la périphérie, hors avenues.');
  commissionEnclave(state, pendingOffer, angleOf(p), radiusOf(p));
  hud.toast('Plan déposé. La construction attend votre GO (irréversible).');
  setArchitect(false);
});

function plotAllowed(p: THREE.Vector3): boolean {
  const r = radiusOf(p);
  const z = zoneAt(p);
  const clearOfGates = Math.abs(p.x) > 12;
  const clearOfOthers = state.enclaves.every((e) => {
    const a = (e.angleDeg * Math.PI) / 180;
    return Math.hypot(Math.cos(a) * e.r - p.x, -Math.sin(a) * e.r - p.z) > 16;
  }) && Math.hypot(LIBERTY_HQ.x - p.x, LIBERTY_HQ.z - p.z) > 22;
  return (z === 'periphery' || (r > RINGS.villas.r - 10 && r < RINGS.city.r + 60)) && clearOfGates && clearOfOthers;
}

window.addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  input.keys.add(e.code);
  if (e.code === 'Tab') {
    e.preventDefault();
    hud.open('deck');
  }
  if (inPortal && ['Digit5', 'Digit6', 'Digit7', 'Digit8'].includes(e.code)) worlds[inPortal].select?.(Number(e.code.slice(5)) - 5);
  if (e.code === 'Escape' && inPortal) leavePortal();
  if (e.code === 'Escape') {
    hud.open(null);
    setArchitect(false);
  }
  if (e.code === 'KeyJ') hud.open('journal');
  if (e.code === 'KeyP') hud.open('phone');
  if (e.code === 'KeyH') hud.open('help');
  if (e.code === 'KeyB') setArchitect(!architect);
  if (e.code === 'Digit1') state.speed = 1;
  if (e.code === 'Digit2') state.speed = 10;
  if (e.code === 'Digit3') state.speed = 60;
  if (e.code === 'Digit4') state.speed = 0;
  if (e.code === 'KeyF') {
    const msg = player.toggleVehicle(actors.tram.position);
    if (msg) hud.toast(msg);
  }
  if (e.code === 'KeyE') interact();
  if (e.code === 'KeyR') {
    const r = acceptRide(state);
    hud.toast(r ? `Course acceptée : ${r.passenger} attend — ${r.pickupLabel}. Prenez la supercar.` : 'Aucune course proposée pour le moment.');
  }
});
window.addEventListener('keyup', (e) => input.keys.delete(e.code));
window.addEventListener('blur', () => input.keys.clear());
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- interactions ----------
type Spot = { label: string; run: () => void };
function nearbySpot(): Spot | null {
  if (player.mode !== 'foot' || inPortal) return null;
  for (const pt of PORTALS) {
    const q = portalPosition(pt.id);
    if (Math.hypot(player.pos.x - q.x, player.pos.z - q.z) < 4.5) return { label: `E — Entrer : ${pt.label}`, run: () => enterPortal(pt.id) };
  }
  const p = player.pos;
  if (Math.hypot(p.x - LANDMARKS.gong.x, p.z - LANDMARKS.gong.z) < 5 || Math.hypot(p.x - LANDMARKS.ceoStation.x, p.z - LANDMARKS.ceoStation.z) < 4)
    return { label: "E — Gong d'Or : Pont de commandement", run: () => hud.open('deck') };
  if (Math.hypot(p.x - LANDMARKS.grandSouk.x, p.z - LANDMARKS.grandSouk.z) < 16) return { label: 'E — Grand Souk : catalogue BD01', run: () => hud.open('souk') };
  if (zoneAt(p) === 'pavilions') {
    const a = angleOf(p);
    const pv = PAVILIONS.reduce((best, x) => (Math.abs(((x.angleDeg - a + 540) % 360) - 180) < Math.abs(((best.angleDeg - a + 540) % 360) - 180) ? x : best));
    return { label: `E — ${pv.name}`, run: () => hud.open('pavilion', pv.id as PavilionId) };
  }
  return null;
}
function interact(): void {
  const s = nearbySpot();
  if (s) {
    document.exitPointerLock?.();
    s.run();
  }
}

// ---------- loop ----------
let gongStrike = 0;
const clock = new THREE.Clock();
let frame = 0;
let saveTimer = 0;
const camPos = new THREE.Vector3(0, 30, 260);
const look = new THREE.Vector3();
(window as unknown as { __madinat: unknown }).__madinat = { get state() { return state; }, player };

function loop(): void {
  const raw = clock.getDelta();
  const dt = Math.min(0.05, raw); // physics and camera stay stable on slow frames
  const time = clock.elapsedTime;
  frame++;
  tick(state, Math.min(0.5, raw)); // the economy keeps real time even when the GPU is slow
  player.obstacles = state.enclaves
    .filter((e) => e.status === 'operational' || e.progress > 0.25)
    .map((e) => ({ ...polarXZ(e.angleDeg, e.r), hw: 6, hd: 6, rot: (e.angleDeg * Math.PI) / 180 }));
  // Fixed-step physics: movement keeps real speed on slow GPUs instead of turning into slow motion.
  const physicsDt = Math.min(0.25, raw);
  const steps = Math.max(1, Math.ceil(physicsDt / (1 / 30)));
  for (let i = 0; i < steps; i++) {
    actors.update(state, physicsDt / steps, time);
    player.update(input, physicsDt / steps, actors.tram.position, actors.tramAngle);
  }

  // Chase camera: in a car or glider the camera swings behind the heading.
  if (['supercar', 'glider'].includes(player.mode) && !(document.pointerLockElement === canvas)) {
    const want = player.vehicles.find((v) => v.pos.equals(player.pos))?.heading;
    if (want !== undefined) input.yaw += Math.atan2(Math.sin(want + Math.PI - input.yaw), Math.cos(want + Math.PI - input.yaw)) * Math.min(1, dt * 3);
  }
  const rig = player.cameraRig();
  const dist = rig.dist * input.zoom;
  const target = new THREE.Vector3(player.pos.x, player.pos.y + 1.6, player.pos.z);
  const desired = new THREE.Vector3(
    target.x + Math.sin(input.yaw) * Math.cos(input.pitch) * dist,
    Math.max(target.y + 0.4, target.y + rig.height * 0.3 + Math.sin(input.pitch) * dist),
    target.z + Math.cos(input.yaw) * Math.cos(input.pitch) * dist,
  );
  camPos.lerp(desired, 1 - Math.exp(-dt * 10));
  look.lerp(target, 1 - Math.exp(-dt * 14));
  camera.position.copy(camPos);
  camera.lookAt(look);
  if (intro) {
    const a = time * 0.05 + 1.2;
    camera.position.set(Math.cos(a) * 260, 95, Math.sin(a) * 260);
    camera.lookAt(0, 8, 0);
  }

  const night = sky.update(hourOf(state), player.pos, city.nightMaterials);
  renderer.toneMappingExposure = 1.05 + night * 0.25;
  const holo = city.dome.getObjectByName('holo');
  if (holo) holo.rotation.y = time * 0.3;
  gongStrike = Math.max(0, gongStrike - dt);
  city.gong.rotation.y = gongStrike > 0 ? Math.sin(time * 18) * 0.35 * (gongStrike / 2.5) : state.approvals.length ? Math.sin(time * 3) * 0.08 : 0;

  if (architect) {
    const p = groundUnderMouse();
    if (p) {
      ghost.position.set(p.x, 5, p.z);
      ghost.rotation.y = (angleOf(p) * Math.PI) / 180;
      (ghost.material as THREE.MeshBasicMaterial).color.set(plotAllowed(p) ? '#7fe3d6' : '#ef4444');
    }
  }
  // Missions: an active ride first, then pending decisions at the Golden Gong.
  const rideMsg = updateRide(state, player.pos, player.mode === 'supercar', player.speed);
  if (rideMsg) hud.toast(rideMsg);
  const ride = currentRide(state);
  const wp = ride && ride.status !== 'offered' ? rideTarget(ride) : state.approvals.length ? { at: LANDMARKS.gong, label: "Gong d'Or" } : null;
  hud.waypoint = wp ? { x: wp.at.x, z: wp.at.z, label: wp.label } : null;
  missions.update(state, hud.waypoint, time);

  const spot = nearbySpot();
  const veh = player.mode === 'foot' ? player.nearestVehicle() : null;
  const nearTram = player.mode === 'foot' && actors.tram.position.distanceTo(player.pos) < 9;
  hud.hint(architect ? 'Mode Architecte — clic : déposer l’enclave · B : quitter' : spot?.label ?? (veh ? 'F — prendre le véhicule' : nearTram ? 'F — monter dans le tram' : null));
  hud.update(state, { x: player.pos.x, z: player.pos.z, heading: player.mode === 'foot' ? player.heading : input.yaw + Math.PI, mode: player.mode }, frame);

  saveTimer += dt;
  if (saveTimer > 10) {
    saveTimer = 0;
    store.set(SAVE_KEY, serialize({ ...state, work: state.work.filter((w) => w.source === 'sim'), liveAgents: [] }));
  }
  if (inPortal) {
    const w = worlds[inPortal];
    const msg = w.update(dt, time, player.pos, state);
    if (msg) hud.toast(msg);
    hud.hint(w.status());
    if (Math.hypot(player.pos.x, player.pos.z - 9) < 2.2) leavePortal();
  }
  portalFrames.children.forEach((f, i) => {
    const veil = f.getObjectByName('veil') as THREE.Mesh;
    (veil.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.15 * Math.sin(time * 2 + i);
  });
  renderer.render(inPortal ? worlds[inPortal].scene : scene, camera);
  requestAnimationFrame(loop);
}
// Title card over a slow orbit of the city; skipped by ?nohelp (tests) and once entered.
let intro = !params.has('nohelp');
const introEl = document.getElementById('intro')!;
if (!intro) introEl.classList.add('gone');
document.body.classList.toggle('intro', intro);
document.getElementById('enter')!.addEventListener('click', () => {
  intro = false;
  introEl.classList.add('gone');
  document.body.classList.remove('intro');
  hud.toast('Bienvenue à Madinat. Le Gong d\'Or est au centre, sous le dôme. H pour l\'aide.');
});
loop();
