// Presence (P4, F-41): who else walks the city, their voice and the shared whiteboard, over the gateway's
// /presence websocket. Voice is WebRTC peer to peer (a mesh: fine for a founder and a few partners); the gateway
// only relays the signaling. No STUN/TURN server is configured: on a LAN or a Tailscale tailnet peers reach each
// other directly, which is the sovereign deployment Madinat targets (docs/DEPLOY.md).
import { create } from 'zustand';
import { LIVE_WORLD_TELEMETRY } from '../world/worldLayout';
import { gatewayWs } from './useOrchestrator';

export interface Visitor {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  ry: number;
  zone: string;
}
export interface Stroke {
  by: string;
  color: string;
  /** Flat [x0, y0, x1, y1, …] in 0..1 board coordinates. */
  points: number[];
}
export interface ChatLine {
  from: string;
  text: string;
  at: number;
}

interface PresenceState {
  connected: boolean;
  you: string | null;
  visitors: Record<string, Visitor>;
  strokes: Stroke[];
  chat: ChatLine[];
  voiceOn: boolean;
  /** Peers whose audio we receive. */
  speaking: Record<string, boolean>;
}

export const usePresence = create<PresenceState>(() => ({ connected: false, you: null, visitors: {}, strokes: [], chat: [], voiceOn: false, speaking: {} }));

let ws: WebSocket | null = null;
let poseTimer: ReturnType<typeof setInterval> | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let zoneOf: () => string = () => 'city';

const send = (m: unknown) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
};

/** Starts presence once (main.tsx). `zone` tells where the founder is (city, a pavillon, a portal). */
export function startPresence(name: string, zone: () => string) {
  // Read-only probe for tests and support: signaling and connection state of each voice peer.
  (window as unknown as { __madinatVoice: () => unknown }).__madinatVoice = () =>
    ({ peers: Object.fromEntries(Object.entries(peers).map(([id, p]) => [id, { sig: p.pc.signalingState, conn: p.pc.connectionState }])), errors: voiceErrors.slice(-5), log: voiceLog.slice() });
  zoneOf = zone;
  if (ws) return;
  const open = () => {
    const sock = new WebSocket(gatewayWs(`/presence?name=${encodeURIComponent(name)}`));
    ws = sock;
    sock.onmessage = (ev) => {
      let m: Record<string, unknown>;
      try {
        m = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      onMessage(m);
    };
    sock.onopen = () => usePresence.setState({ connected: true });
    sock.onclose = () => {
      usePresence.setState({ connected: false, visitors: {} });
      for (const id of Object.keys(peers)) dropPeer(id);
      ws = null;
      retry = setTimeout(open, 4000);
    };
    sock.onerror = () => sock.close();
  };
  open();
  let lastSent = '';
  poseTimer = setInterval(() => {
    const p = LIVE_WORLD_TELEMETRY.playerPos;
    const pose = { t: 'pose', x: +p[0].toFixed(2), y: +p[1].toFixed(2), z: +p[2].toFixed(2), ry: +LIVE_WORLD_TELEMETRY.playerRotY.toFixed(3), zone: zoneOf() };
    const key = JSON.stringify(pose);
    if (key !== lastSent) {
      lastSent = key;
      send(pose);
    }
    updateVolumes();
  }, 120);
}

export function stopPresence() {
  if (poseTimer) clearInterval(poseTimer);
  if (retry) clearTimeout(retry);
  ws?.close();
  ws = null;
}

function onMessage(m: Record<string, unknown>) {
  const st = usePresence.getState();
  switch (m.t) {
    case 'welcome': {
      const visitors: Record<string, Visitor> = {};
      for (const v of m.visitors as Visitor[]) visitors[v.id] = v;
      usePresence.setState({ you: m.you as string, visitors, strokes: (m.strokes as Stroke[]) ?? [] });
      if (st.voiceOn) for (const id of Object.keys(visitors)) if (id !== m.you) void callIfOfferer(id);
      break;
    }
    case 'join': {
      const v = m.visitor as Visitor;
      usePresence.setState({ visitors: { ...st.visitors, [v.id]: v } });
      if (st.voiceOn) void callIfOfferer(v.id);
      break;
    }
    case 'leave': {
      const { [m.id as string]: _gone, ...rest } = st.visitors;
      usePresence.setState({ visitors: rest });
      dropPeer(m.id as string);
      break;
    }
    case 'pose': {
      const cur = st.visitors[m.id as string];
      if (cur) usePresence.setState({ visitors: { ...st.visitors, [cur.id]: { ...cur, x: m.x as number, y: m.y as number, z: m.z as number, ry: m.ry as number, zone: m.zone as string } } });
      break;
    }
    case 'stroke':
      usePresence.setState({ strokes: [...st.strokes, m.stroke as Stroke].slice(-400) });
      break;
    case 'board':
      usePresence.setState({ strokes: (m.strokes as Stroke[]) ?? [] });
      break;
    case 'chat':
      usePresence.setState({ chat: [...st.chat, { from: m.from as string, text: m.text as string, at: m.at as number }].slice(-80) });
      break;
    case 'signal':
      onSignal(m.from as string, m.data as SignalData).catch((e) => {
        voiceErrors.push(String(e));
        console.warn('voice: signal failed', e);
      });
      break;
  }
}

export const sendStroke = (color: string, points: number[]) => send({ t: 'stroke', color, points });
export const sendChat = (text: string) => send({ t: 'chat', text });
export async function clearBoard() {
  await fetch('/api/whiteboard', { method: 'DELETE', credentials: 'same-origin' });
}

// ---------- voice: WebRTC mesh, signaled through the gateway ----------
type SignalData = { sdp?: RTCSessionDescriptionInit; ice?: RTCIceCandidateInit; ring?: boolean; bye?: boolean };
const voiceErrors: string[] = [];
/** Last signaling steps, for the read-only probe (support and tests). */
const voiceLog: string[] = [];
const vlog = (m: string) => {
  voiceLog.push(`${Math.round(performance.now())} ${m}`);
  if (voiceLog.length > 60) voiceLog.shift();
};
interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
}
const peers: Record<string, Peer> = {};
/** Peers we are calling right now: a ring during a call must not close the connection being set up. */
const calling = new Set<string>();
let mic: MediaStream | null = null;

function peer(id: string): Peer {
  if (peers[id]) return peers[id];
  const pc = new RTCPeerConnection({ iceServers: [] });
  const audio = new Audio();
  audio.autoplay = true;
  pc.onicecandidate = (e) => e.candidate && send({ t: 'signal', to: id, data: { ice: e.candidate.toJSON() } });
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0];
    usePresence.setState({ speaking: { ...usePresence.getState().speaking, [id]: true } });
  };
  if (mic) for (const t of mic.getTracks()) pc.addTrack(t, mic);
  peers[id] = { pc, audio };
  return peers[id];
}

function dropPeer(id: string) {
  calling.delete(id);
  const p = peers[id];
  if (!p) return;
  p.pc.close();
  p.audio.srcObject = null;
  delete peers[id];
  const { [id]: _x, ...rest } = usePresence.getState().speaking;
  usePresence.setState({ speaking: rest });
}

/** The visitor with the smaller id makes the offer, so two peers never both call. */
async function callIfOfferer(id: string, ring = false) {
  const you = usePresence.getState().you;
  if (!you) return;
  // Not the offerer: ring, so the offerer (who may have turned voice on first) calls afresh.
  if (you > id) return void (ring && send({ t: 'signal', to: id, data: { ring: true } }));
  // A call still being set up will reach the other side, which has voice on now: no second call.
  if (calling.has(id)) return void vlog(`call to ${id} already in progress`);
  if (peers[id]) dropPeer(id);
  calling.add(id);
  const { pc } = peer(id);
  // A closed connection leaves its pending promises unsettled: stop as soon as this one is superseded.
  const current = () => peers[id]?.pc === pc;
  try {
    const offer = await pc.createOffer();
    if (!current()) return;
    await pc.setLocalDescription(offer);
    if (!current()) return;
    send({ t: 'signal', to: id, data: { sdp: pc.localDescription!.toJSON() } });
    vlog(`offer sent to ${id}`);
  } finally {
    if (current()) calling.delete(id);
  }
}

async function onSignal(from: string, data: SignalData) {
  vlog(`recv ${data.sdp ? data.sdp.type : data.ice ? 'ice' : data.ring ? 'ring' : data.bye ? 'bye' : '?'} from ${from} voiceOn=${usePresence.getState().voiceOn}`);
  if (!usePresence.getState().voiceOn) return;
  if (data.bye) return dropPeer(from);
  if (data.ring) return callIfOfferer(from);
  // A new offer means the other side started a fresh connection: never reuse a stale one for it.
  if (data.sdp?.type === 'offer' && peers[from] && peers[from].pc.signalingState !== 'stable') dropPeer(from);
  if (data.sdp?.type === 'offer' && peers[from]?.pc.remoteDescription) dropPeer(from);
  const { pc } = peer(from);
  if (data.sdp) {
    await pc.setRemoteDescription(data.sdp);
    vlog(`setRemote ${data.sdp.type} ok state=${pc.signalingState}`);
    if (data.sdp.type === 'offer') {
      if (peers[from]?.pc !== pc) return;
      const answer = await pc.createAnswer();
      vlog('createAnswer ok');
      if (peers[from]?.pc !== pc) return;
      await pc.setLocalDescription(answer);
      if (peers[from]?.pc !== pc) return;
      vlog('setLocal answer ok');
      send({ t: 'signal', to: from, data: { sdp: pc.localDescription!.toJSON() } });
      vlog('answer sent');
    }
  } else if (data.ice) {
    await pc.addIceCandidate(data.ice).catch(() => {});
  }
}

export async function setVoice(on: boolean): Promise<string | null> {
  if (on) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      return `Micro refusé ou absent : ${String(e)}`;
    }
    usePresence.setState({ voiceOn: true });
    const { visitors, you } = usePresence.getState();
    // Not awaited: the button must answer at once, whatever the handshake does.
    for (const id of Object.keys(visitors))
      if (id !== you) callIfOfferer(id, true).catch((e) => voiceErrors.push(String(e)));
  } else {
    usePresence.setState({ voiceOn: false });
    for (const id of Object.keys(peers)) {
      send({ t: 'signal', to: id, data: { bye: true } });
      dropPeer(id);
    }
    mic?.getTracks().forEach((t) => t.stop());
    mic = null;
  }
  return null;
}

/** Proximity voice: full volume within 8 m in the same zone, silent past 60 m or in another zone. */
function updateVolumes() {
  const { visitors } = usePresence.getState();
  const p = LIVE_WORLD_TELEMETRY.playerPos;
  const here = zoneOf();
  for (const [id, { audio }] of Object.entries(peers)) {
    const v = visitors[id];
    if (!v) continue;
    const d = Math.hypot(v.x - p[0], v.z - p[2]);
    audio.volume = v.zone !== here ? 0 : d <= 8 ? 1 : d >= 60 ? 0 : 1 - (d - 8) / 52;
  }
}
