// L1 — The Civilization Engine. Five engines in one deterministic, framework-free simulation (Art Bible §12):
//   Life        (The Sims)     agents have needs, rhythms and social time — never 24/7 grinding;
//   Production  (Factorio)     work items flow between pavilions through a dependency graph, carried by drones;
//   Construction(Cities)       enterprise enclaves are commissioned, built and become operational;
//   Command     (Star Trek)    a governance queue sized to the founder's real attention (Anti-Burnout);
//   Energy      (Solarpunk)    the city only computes what the sun and the battery allow (Sobriété).
// The Immersion engine (open world, vehicles) lives in src/world and only *reads* this state.
// Honesty rule (SPEC-001 non-negotiable #1): every item carries its source; 'sim' items are labelled SIMULÉ and
// 'live' items (GitHub) are never advanced by the simulation — reality is read, not invented.

import { PAVILIONS, PAVILION_BY_ID, RECIPES, type PavilionId, type WorkKind } from './ontology';
import { OFFERS } from '../data/bd01Catalogue';
import { stepRides, type LibertyLedger, type Ride } from './rides';

export type Source = 'sim' | 'live';

export type AgentActivity = 'working' | 'reviewing' | 'coffee' | 'meeting' | 'resting' | 'walking' | 'waiting';

export interface Agent {
  id: string;
  name: string;
  pavilion: PavilionId;
  role: 'B3' | 'QA' | 'VP';
  desk: number;
  activity: AgentActivity;
  needs: { energy: number; focus: number; social: number };
  workId: string | null;
}

export type WorkStatus = 'backlog' | 'in_progress' | 'review' | 'fix' | 'ready' | 'merged' | 'blocked' | 'partial';

export interface WorkItem {
  id: string;
  kind: WorkKind;
  title: string;
  pavilion: PavilionId;
  status: WorkStatus;
  progress: number;
  reviewFails: number;
  assignee: string | null;
  source: Source;
  url?: string;
  /** Which live system the item was read from ('github', 'cubefarm'); absent for simulated items. */
  origin?: string;
  createdAt: number;
  doneAt?: number;
}

export interface Package {
  id: string;
  kind: WorkKind;
  from: PavilionId;
  to: PavilionId;
  t: number;
}

export type ApprovalKind = 'unblock' | 'spend' | 'construction' | 'hire';

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  ref: string | null;
  createdAt: number;
  irreversible: boolean;
}

export interface Enclave {
  id: string;
  name: string;
  offerId: string;
  angleDeg: number;
  r: number;
  progress: number;
  status: 'blueprint' | 'awaiting_go' | 'building' | 'operational';
  source: Source;
}

export interface JournalEntry {
  at: number;
  type: string;
  text: string;
  source: Source;
}

export interface CityState {
  seed: number;
  rngState: number;
  minutes: number;
  speed: number;
  energy: { solarKw: number; demandKw: number; batteryKwh: number; capacityKwh: number; roofsKwp: number };
  attention: { points: number; max: number };
  agents: Agent[];
  work: WorkItem[];
  packages: Package[];
  inventory: Record<PavilionId, Partial<Record<WorkKind, number>>>;
  approvals: Approval[];
  enclaves: Enclave[];
  journal: JournalEntry[];
  shipped: Partial<Record<WorkKind, number>>;
  autoMerge: boolean;
  counter: number;
  /** Agents read from live orchestrators; never persisted. */
  liveAgents?: LiveAgent[];
  /** Liberty Ride driving missions (see rides.ts). Optional so older saves still load. */
  rides?: Ride[];
  liberty?: LibertyLedger;
  /** Best times in the Forge portal worlds (seconds). */
  portalBest?: { dunes?: number };
}

// ---------- deterministic RNG (mulberry32) ----------
function rand(s: CityState): number {
  let t = (s.rngState = (s.rngState + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const FIRST = ['Ada', 'Ibn', 'Noor', 'Kepler', 'Zahra', 'Turing', 'Layla', 'Hypatia', 'Omar', 'Grace', 'Yara', 'Musa', 'Lin', 'Sami', 'Ines', 'Rumi'];
const LAST = ['Haytham', 'Khwarizmi', 'Sina', 'Rushd', 'Battuta', 'Jabir', 'Biruni', 'Farabi'];

const KW_PER_WORKING_AGENT = 1.2;
const BASE_CITY_KW = 18;
export const MINUTES_PER_DAY = 1440;
const JOURNAL_MAX = 400;
const BACKLOG_CAP = 4;

function nextId(s: CityState, prefix: string): string {
  s.counter += 1;
  return `${prefix}-${s.counter.toString(36).toUpperCase()}`;
}

function log(s: CityState, type: string, text: string, source: Source = 'sim'): void {
  s.journal.push({ at: s.minutes, type, text, source });
  if (s.journal.length > JOURNAL_MAX) s.journal.splice(0, s.journal.length - JOURNAL_MAX);
}

export function createCity(seed = 1447): CityState {
  const s: CityState = {
    seed,
    rngState: seed,
    minutes: 7 * 60,
    speed: 1,
    energy: { solarKw: 0, demandKw: 0, batteryKwh: 260, capacityKwh: 400, roofsKwp: 120 },
    attention: { points: 6, max: 6 },
    agents: [],
    work: [],
    packages: [],
    inventory: Object.fromEntries(PAVILIONS.map((p) => [p.id, {}])) as CityState['inventory'],
    approvals: [],
    enclaves: [],
    journal: [],
    shipped: {},
    autoMerge: true,
    counter: 0,
  };
  for (const p of PAVILIONS) {
    s.agents.push(makeAgent(s, p.id, 'VP', 0));
    for (let d = 1; d <= 4; d++) s.agents.push(makeAgent(s, p.id, 'B3', d));
    s.agents.push(makeAgent(s, p.id, 'QA', 5));
  }
  log(s, 'boot', `Madinat s'éveille : ${s.agents.length} agents, 8 pavillons, batterie ${s.energy.batteryKwh} kWh.`);
  return s;
}

function makeAgent(s: CityState, pavilion: PavilionId, role: Agent['role'], desk: number): Agent {
  const name = role === 'VP' ? PAVILION_BY_ID[pavilion].lead : `${FIRST[Math.floor(rand(s) * FIRST.length)]} ${LAST[Math.floor(rand(s) * LAST.length)]}`;
  return {
    id: nextId(s, 'AG'),
    name,
    pavilion,
    role,
    desk,
    activity: 'walking',
    needs: { energy: 0.7 + rand(s) * 0.3, focus: 0.6 + rand(s) * 0.4, social: 0.5 + rand(s) * 0.5 },
    workId: null,
  };
}

// ---------- clock & energy ----------
export function hourOf(s: CityState): number {
  return (s.minutes % MINUTES_PER_DAY) / 60;
}

export function dayOf(s: CityState): number {
  return Math.floor(s.minutes / MINUTES_PER_DAY) + 1;
}

/** Sun elevation factor 0..1 (sunrise 6h, noon peak, sunset 18h). */
export function sunFactor(hour: number): number {
  return Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
}

function stepEnergy(s: CityState, dtMin: number): number {
  const working = s.agents.filter((a) => a.activity === 'working' || a.activity === 'reviewing').length;
  const building = s.enclaves.filter((e) => e.status === 'building').length;
  const operational = s.enclaves.filter((e) => e.status === 'operational').length;
  s.energy.roofsKwp = 120 + operational * 12;
  s.energy.solarKw = s.energy.roofsKwp * sunFactor(hourOf(s));
  s.energy.demandKw = BASE_CITY_KW + working * KW_PER_WORKING_AGENT + building * 8;
  const deltaKwh = ((s.energy.solarKw - s.energy.demandKw) * dtMin) / 60;
  s.energy.batteryKwh = Math.min(s.energy.capacityKwh, Math.max(0, s.energy.batteryKwh + deltaKwh));
  // Power factor: full speed while the sun or the battery covers demand; sober crawl otherwise.
  if (s.energy.solarKw >= s.energy.demandKw || s.energy.batteryKwh > 5) return 1;
  return Math.max(0.15, s.energy.solarKw / Math.max(1, s.energy.demandKw));
}

// ---------- Life engine ----------
function onShift(hour: number, role: Agent['role']): boolean {
  return role === 'QA' ? hour >= 9 && hour < 19 : hour >= 8 && hour < 18;
}

function decide(s: CityState, a: Agent): AgentActivity {
  const h = hourOf(s);
  if (a.activity === 'waiting') return 'waiting';
  if (!onShift(h, a.role) || a.needs.energy < 0.15) return 'resting';
  if (a.needs.focus < 0.25) return 'coffee';
  if (a.needs.social < 0.2) return 'meeting';
  if (a.role === 'QA') return s.work.some((w) => w.pavilion === a.pavilion && w.status === 'review' && w.source === 'sim') ? 'reviewing' : 'walking';
  if (a.role === 'VP') return h >= 10 && h < 11 ? 'meeting' : 'working';
  return 'working';
}

function stepNeeds(a: Agent, dtMin: number): void {
  const k = dtMin / 60;
  const n = a.needs;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  switch (a.activity) {
    case 'working':
    case 'reviewing':
      n.energy = clamp(n.energy - 0.06 * k);
      n.focus = clamp(n.focus - 0.14 * k);
      n.social = clamp(n.social - 0.08 * k);
      break;
    case 'coffee':
      n.focus = clamp(n.focus + 0.9 * k);
      n.social = clamp(n.social + 0.2 * k);
      break;
    case 'meeting':
      n.social = clamp(n.social + 0.8 * k);
      n.focus = clamp(n.focus - 0.02 * k);
      break;
    case 'resting':
      n.energy = clamp(n.energy + 0.12 * k);
      n.focus = clamp(n.focus + 0.1 * k);
      n.social = clamp(n.social + 0.03 * k);
      break;
    default:
      n.energy = clamp(n.energy - 0.01 * k);
  }
  // Leave the coffee lounge / meeting once refreshed (hysteresis avoids flicker).
  if (a.activity === 'coffee' && n.focus > 0.85) a.activity = 'walking';
  if (a.activity === 'meeting' && n.social > 0.85) a.activity = 'walking';
}

// ---------- Production engine ----------
function consumerOf(kind: WorkKind): PavilionId | null {
  for (const k of Object.keys(RECIPES) as WorkKind[]) if (RECIPES[k].needs.includes(kind)) return RECIPES[k].from;
  return null;
}

function spawnWork(s: CityState, dtMin: number): void {
  for (const p of PAVILIONS) {
    const open = s.work.filter((w) => w.pavilion === p.id && w.source === 'sim' && !['merged', 'partial'].includes(w.status)).length;
    if (open >= BACKLOG_CAP) continue;
    const recipe = RECIPES[p.produces];
    const inv = s.inventory[p.id];
    if (recipe.needs.length === 0) {
      const demand = 1 + s.enclaves.filter((e) => e.status === 'operational').length * 0.5;
      if (rand(s) > 0.02 * demand * dtMin) continue;
    } else if (!recipe.needs.every((k) => (inv[k] ?? 0) > 0)) continue;
    for (const k of recipe.needs) inv[k] = (inv[k] ?? 0) - 1;
    const w: WorkItem = {
      id: nextId(s, 'WI'),
      kind: p.produces,
      title: `${recipe.label} #${s.counter}`,
      pavilion: p.id,
      status: 'backlog',
      progress: 0,
      reviewFails: 0,
      assignee: null,
      source: 'sim',
      createdAt: s.minutes,
    };
    s.work.push(w);
  }
}

function stepWork(s: CityState, dtMin: number, power: number): void {
  const byId = new Map(s.agents.map((a) => [a.id, a]));
  // Assignment: idle working B3 agents take the oldest backlog item of their pavilion.
  for (const a of s.agents) {
    if (a.role !== 'B3' || a.activity !== 'working' || a.workId) continue;
    // Items dropped at the end of a shift (in_progress, fix) are resumed first, then the oldest backlog item.
    const mine = (x: WorkItem) => x.pavilion === a.pavilion && x.source === 'sim' && !x.assignee;
    const w =
      s.work.find((x) => mine(x) && (x.status === 'in_progress' || x.status === 'fix')) ??
      s.work.find((x) => mine(x) && x.status === 'backlog');
    if (!w) continue;
    w.assignee = a.id;
    a.workId = w.id;
    if (w.status === 'backlog') w.status = 'in_progress';
  }
  for (const w of s.work) {
    if (w.source !== 'sim') continue;
    const a = w.assignee ? byId.get(w.assignee) : undefined;
    if ((w.status === 'in_progress' || w.status === 'fix') && a && a.activity === 'working') {
      const eff = 0.5 + 0.5 * a.needs.focus;
      w.progress = Math.min(1, w.progress + (dtMin / 90) * eff * power);
      if (w.progress >= 1) {
        w.status = 'review';
        a.workId = null;
        w.assignee = null;
      }
    } else if (w.status === 'review') {
      const qa = s.agents.find((x) => x.pavilion === w.pavilion && x.role === 'QA' && x.activity === 'reviewing');
      if (!qa) continue;
      // One review takes ~20 game minutes; the verdict depends on the QA agent's focus (independent reviewer).
      if (rand(s) > dtMin / 20) continue;
      const pass = rand(s) < 0.55 + 0.4 * qa.needs.focus;
      if (pass) {
        w.status = s.autoMerge ? 'merged' : 'ready';
        if (w.status === 'merged') ship(s, w);
      } else {
        w.reviewFails += 1;
        if (w.reviewFails >= 2) {
          w.status = 'blocked';
          raise(s, 'unblock', `Débloquer « ${w.title} » (2 revues QA échouées)`, w.id, false);
          log(s, 'qa', `${PAVILION_BY_ID[w.pavilion].short} : « ${w.title} » bloqué après 2 échecs QA → escalade CEO.`);
        } else {
          w.status = 'fix';
          w.progress = 0.6;
        }
      }
    }
  }
}

function ship(s: CityState, w: WorkItem): void {
  w.doneAt = s.minutes;
  s.shipped[w.kind] = (s.shipped[w.kind] ?? 0) + 1;
  const to = consumerOf(w.kind);
  if (to) s.packages.push({ id: nextId(s, 'PK'), kind: w.kind, from: w.pavilion, to, t: 0 });
  log(s, 'gong', `Gong d'Or — ${PAVILION_BY_ID[w.pavilion].short} livre « ${w.title} »${to ? ` → drone vers ${PAVILION_BY_ID[to].short}` : ''}.`, w.source);
}

function stepPackages(s: CityState, dtMin: number): void {
  for (const p of s.packages) p.t = Math.min(1, p.t + dtMin / 12);
  for (const p of s.packages.filter((x) => x.t >= 1)) {
    const inv = s.inventory[p.to];
    inv[p.kind] = (inv[p.kind] ?? 0) + 1;
  }
  s.packages = s.packages.filter((x) => x.t < 1);
}

// ---------- Command engine (governance sized to the founder's attention) ----------
function raise(s: CityState, kind: ApprovalKind, title: string, ref: string | null, irreversible: boolean): void {
  if (s.approvals.some((a) => a.ref === ref && ref)) return;
  s.approvals.push({ id: nextId(s, 'GO'), kind, title, ref, createdAt: s.minutes, irreversible });
}

/** Anti-Burnout: more than 7 pending decisions is a red flag, not a to-do list. */
export function burnoutRisk(s: CityState): 'calm' | 'busy' | 'overload' {
  const n = s.approvals.length;
  return n <= 3 ? 'calm' : n <= 7 ? 'busy' : 'overload';
}

function resolve(s: CityState, ap: Approval, approve: boolean): void {
  s.approvals = s.approvals.filter((x) => x.id !== ap.id);
  if (ap.kind === 'unblock' && ap.ref) {
    const w = s.work.find((x) => x.id === ap.ref);
    if (w) {
      // Unblock = reassign to a different solver; refusing keeps the partial result as a first-class status.
      w.status = approve ? 'fix' : 'partial';
      w.reviewFails = approve ? 1 : w.reviewFails;
      w.progress = approve ? 0.5 : w.progress;
      w.assignee = null;
    }
  }
  if (ap.kind === 'construction' && ap.ref) {
    const e = s.enclaves.find((x) => x.id === ap.ref);
    if (e) e.status = approve ? 'building' : 'blueprint';
  }
  log(s, 'go', `${approve ? 'GO' : 'NON'} — ${ap.title}`);
}

/** Decide one item: costs 1 attention point. */
export function decideOne(s: CityState, approvalId: string, approve: boolean): boolean {
  const ap = s.approvals.find((a) => a.id === approvalId);
  if (!ap || s.attention.points < 1) return false;
  s.attention.points -= 1;
  resolve(s, ap, approve);
  return true;
}

/** One grouped GO for everything pending: costs 2 attention points whatever the size (batching is cheaper). */
export function grantBatchGo(s: CityState): number {
  if (s.approvals.length === 0 || s.attention.points < 2) return 0;
  s.attention.points -= 2;
  const all = [...s.approvals];
  for (const ap of all) resolve(s, ap, true);
  log(s, 'go', `GO groupé : ${all.length} décisions en une fois.`);
  return all.length;
}

// ---------- Construction engine ----------
export function commissionEnclave(s: CityState, offerId: string, angleDeg: number, r: number): Enclave {
  const offer = OFFERS.find((o) => o.id === offerId) ?? OFFERS[0];
  const e: Enclave = {
    id: nextId(s, 'EN'),
    name: `Enclave ${offer.name}`,
    offerId: offer.id,
    angleDeg,
    r,
    progress: 0,
    status: 'awaiting_go',
    source: 'sim',
  };
  s.enclaves.push(e);
  raise(s, 'construction', `Construire ${e.name} (${Math.round(angleDeg)}°, ${Math.round(r)} m)`, e.id, true);
  log(s, 'architect', `Plan déposé : ${e.name}. En attente du GO souverain.`);
  return e;
}

function stepConstruction(s: CityState, dtMin: number, power: number): void {
  for (const e of s.enclaves) {
    if (e.status !== 'building') continue;
    e.progress = Math.min(1, e.progress + (dtMin / 240) * power);
    if (e.progress >= 1) {
      e.status = 'operational';
      log(s, 'architect', `${e.name} est opérationnelle : +12 kWc de toitures, la demande de leads augmente.`);
    }
  }
}

// ---------- live data (read-only) ----------
/** An agent read from a live orchestrator (Cubefarm, Agent Office). Shown, never simulated. */
export interface LiveAgent {
  id: string;
  name: string;
  pavilion: PavilionId | null;
  status: string;
  task: string;
  waiting: boolean;
  origin: string;
}

export type LiveItem = Omit<WorkItem, 'createdAt' | 'reviewFails' | 'progress'>;

/**
 * Replace the live items of one origin with a fresh read. The simulation never advances them, and items of other
 * origins (another live source, the simulation) are untouched. Logs only when the count changes, so a 250 ms
 * websocket stream does not flood the R10 journal.
 */
export function ingestLive(s: CityState, items: LiveItem[], origin = 'github', roster?: LiveAgent[]): void {
  const before = s.work.filter((w) => w.source === 'live' && (w.origin ?? 'github') === origin).length;
  const keep = new Map(s.work.filter((w) => w.source === 'live' && (w.origin ?? 'github') === origin).map((w) => [w.id, w.createdAt]));
  s.work = s.work.filter((w) => !(w.source === 'live' && (w.origin ?? 'github') === origin));
  for (const it of items)
    s.work.push({ ...it, origin, createdAt: keep.get(it.id) ?? s.minutes, reviewFails: 0, progress: it.status === 'merged' ? 1 : 0 });
  if (roster) s.liveAgents = [...(s.liveAgents ?? []).filter((a) => a.origin !== origin), ...roster];
  if (before !== items.length) log(s, 'live', `Lecture LIVE ${origin} : ${items.length} éléments mappés sur les pavillons.`, 'live');
}

/** Forget everything read from one live origin (disconnect). */
export function dropLive(s: CityState, origin: string): void {
  s.work = s.work.filter((w) => !(w.source === 'live' && (w.origin ?? 'github') === origin));
  s.liveAgents = (s.liveAgents ?? []).filter((a) => a.origin !== origin);
}

// ---------- main tick ----------
const SUBSTEP_MIN = 5;

/** Advance the city by dtRealSec of wall time at the current speed (1 real second = `speed` game minutes). */
export function tick(s: CityState, dtRealSec: number): void {
  let remaining = Math.min(60, dtRealSec * s.speed);
  while (remaining > 1e-6) {
    const step = Math.min(SUBSTEP_MIN, remaining);
    step1(s, step);
    remaining -= step;
  }
}

function step1(s: CityState, dtMin: number): void {
  const prevDay = dayOf(s);
  s.minutes += dtMin;
  if (dayOf(s) !== prevDay) {
    s.attention.points = s.attention.max;
    log(s, 'dawn', `Jour ${dayOf(s)} — attention du fondateur restaurée (${s.attention.max} pts).`);
  }
  s.attention.points = Math.min(s.attention.max, s.attention.points + dtMin / 240);
  const power = stepEnergy(s, dtMin);
  for (const a of s.agents) {
    stepNeeds(a, dtMin);
    if (a.activity === 'coffee' || a.activity === 'meeting') continue;
    const next = decide(s, a);
    if (next !== 'working' && a.workId) {
      const w = s.work.find((x) => x.id === a.workId);
      if (w) w.assignee = null;
      a.workId = null;
    }
    a.activity = next;
  }
  spawnWork(s, dtMin);
  stepWork(s, dtMin, power);
  stepPackages(s, dtMin);
  stepConstruction(s, dtMin, power);
  stepRides(s);
  // Keep the board readable: forget merged sim items after two game days.
  s.work = s.work.filter((w) => !(w.source === 'sim' && w.status === 'merged' && s.minutes - (w.doneAt ?? 0) > 2 * MINUTES_PER_DAY));
}

export function serialize(s: CityState): string {
  return JSON.stringify(s);
}

export function deserialize(json: string): CityState | null {
  try {
    const s = JSON.parse(json) as CityState;
    return s && Array.isArray(s.agents) && typeof s.minutes === 'number' ? s : null;
  } catch {
    return null;
  }
}
