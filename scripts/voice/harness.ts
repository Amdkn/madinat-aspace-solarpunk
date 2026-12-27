// Two-visitor voice harness (e2e:voice): the real presence module, without the 3D scene, so the WebRTC handshake
// is tested at full speed. Store first: it loads CollisionEngine before worldLayout, the order their cycle needs.
import '../../src/store/useWorldStore';
import { startPresence, setVoice, usePresence } from '../../src/orchestrator/presence';

const name = new URLSearchParams(location.search).get('name') ?? 'visiteur';
startPresence(name, () => 'city');
(window as unknown as { __v: unknown }).__v = { setVoice, state: () => usePresence.getState() };
