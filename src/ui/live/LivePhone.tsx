// The smartphone [P] on a live orchestrator: the thread with A0 Amadeus, the CEO agent who runs the company (S1.5,
// F-14), with dictation [V] (Web Speech) and the CEO's replies read aloud; and the recruitment lobby (S1.6, F-15):
// the CEO's hire proposals to approve, and direct hires (CLI, model, effort, local or cloud).
import React, { useEffect, useRef, useState } from 'react';
import { commands } from '../../orchestrator/commands';
import { useOrchestrator } from '../../orchestrator/useOrchestrator';
import { useWorldStore } from '../../store/useWorldStore';

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

export function speechRecognition(): SpeechRec | null {
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!C) return null;
  const r = new C();
  r.lang = 'fr-FR';
  r.interimResults = false;
  r.continuous = false;
  return r;
}

/** Dictation into a text setter: returns start/stop and whether it's listening. */
export function useDictation(onText: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const rec = useRef<SpeechRec | null>(null);
  const start = () => {
    const r = speechRecognition();
    if (!r) {
      useWorldStore.getState().pushToast('Dictée indisponible dans ce navigateur (Web Speech)');
      return;
    }
    rec.current = r;
    r.onresult = (e) => {
      const text = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join(' ');
      onText(text);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    setListening(true);
    r.start();
  };
  const stop = () => rec.current?.stop();
  return { listening, start, stop };
}

export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text.slice(0, 600));
  u.lang = 'fr-FR';
  window.speechSynthesis.speak(u);
}

const fmt = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export const LivePhone: React.FC = () => {
  const snap = useOrchestrator((s) => s.snapshot);
  const [tab, setTab] = useState<'ceo' | 'lobby'>('ceo');
  const [text, setText] = useState('');
  const [voice, setVoice] = useState(() => localStorage.getItem('madinat:ceo-voice') === 'on');
  const dict = useDictation((t) => setText((cur) => (cur ? `${cur} ${t}` : t)));
  const feed = useRef<HTMLDivElement>(null);
  const lastSpoken = useRef<number>(Date.now());
  const messages = snap?.messages ?? [];

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight });
    if (!voice) return;
    for (const m of messages) {
      if (m.from === 'ceo' && m.at > lastSpoken.current) {
        speak(m.text);
        lastSpoken.current = m.at;
      }
    }
  }, [messages, voice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (e.key === 'v' || e.key === 'V') (dict.listening ? dict.stop : dict.start)();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    try {
      await commands.messageCeo(t);
    } catch {
      setText(t);
    }
  };

  const hires = snap?.hireRequests ?? [];
  return (
    <div
      data-testid="live-phone"
      style={{ position: 'fixed', bottom: 20, right: 350, width: 350, height: 520, zIndex: 55, background: '#090d16', border: '3px solid #334155', borderRadius: 32, padding: 16, display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px rgba(0,0,0,0.65)' }}
    >
      <div style={{ alignSelf: 'center', padding: '3px 12px', borderRadius: 999, background: '#000', border: '1px solid rgba(251,191,36,0.35)', fontSize: 10, color: '#fbbf24', fontWeight: 700, marginBottom: 10 }}>
        ● A0 AMADEUS · CEO {snap?.demo ? '(démo)' : ''}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
        {(['ceo', 'lobby'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            style={{ flex: 1, padding: '6px 0', borderRadius: 8, border: 'none', fontSize: 11, fontWeight: 800, cursor: 'pointer', background: tab === k ? '#f59e0b' : 'rgba(255,255,255,0.08)', color: tab === k ? '#0f172a' : '#cbd5e1' }}
          >
            {k === 'ceo' ? 'Fil CEO' : `Lobby (${hires.length})`}
          </button>
        ))}
        <button
          title="Lire à voix haute les réponses du CEO"
          onClick={() => {
            const v = !voice;
            setVoice(v);
            localStorage.setItem('madinat:ceo-voice', v ? 'on' : 'off');
            lastSpoken.current = Date.now();
          }}
          style={{ padding: '6px 9px', borderRadius: 8, border: 'none', cursor: 'pointer', background: voice ? '#14b8a6' : 'rgba(255,255,255,0.08)', color: voice ? '#0f172a' : '#cbd5e1', fontSize: 12 }}
        >
          {voice ? '🔊' : '🔈'}
        </button>
      </div>

      {tab === 'ceo' ? (
        <>
          <div ref={feed} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7, paddingRight: 4 }}>
            {messages.length === 0 && <div style={{ color: '#64748b', fontSize: 11.5 }}>Dis au CEO ce que l’entreprise doit construire : il écrit les issues et dimensionne l’équipe.</div>}
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.from === 'manager' ? 'flex-end' : 'flex-start',
                  maxWidth: '88%',
                  padding: '7px 10px',
                  borderRadius: 12,
                  fontSize: 11.5,
                  lineHeight: 1.4,
                  whiteSpace: 'pre-wrap',
                  background: m.from === 'manager' ? '#d97706' : m.from === 'office' ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.08)',
                  color: '#f8fafc',
                }}
              >
                {m.text}
                <div style={{ fontSize: 9, opacity: 0.6, marginTop: 3 }}>
                  {m.from === 'ceo' ? 'CEO' : m.from === 'office' ? 'Bâtiment' : 'Toi'} · {fmt(m.at)}
                </div>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            style={{ display: 'flex', gap: 6, marginTop: 8 }}
          >
            <button
              type="button"
              title="Dicter [V]"
              onClick={dict.listening ? dict.stop : dict.start}
              style={{ background: dict.listening ? '#ef4444' : 'rgba(255,255,255,0.1)', color: '#fff', border: 'none', borderRadius: 9, padding: '0 10px', cursor: 'pointer' }}
            >
              {dict.listening ? '●' : '🎙'}
            </button>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Parle au CEO… (V pour dicter)"
              style={{ flex: 1, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 9, padding: '7px 10px', color: '#fff', fontSize: 11.5 }}
            />
            <button type="submit" style={{ background: '#f59e0b', color: '#0f172a', border: 'none', borderRadius: 9, padding: '0 12px', fontWeight: 800, cursor: 'pointer' }}>
              ↑
            </button>
          </form>
        </>
      ) : (
        <Lobby />
      )}
    </div>
  );
};

const Lobby: React.FC = () => {
  const snap = useOrchestrator((s) => s.snapshot);
  const pushToast = useWorldStore((s) => s.pushToast);
  const [repoId, setRepoId] = useState('');
  const [cli, setCli] = useState('claude');
  const [effort, setEffort] = useState('');
  const [host, setHost] = useState('local');
  const [name, setName] = useState('');
  const floors = snap?.floors ?? [];
  const target = repoId || floors[0]?.repoId || '';
  const sel: React.CSSProperties = { background: 'rgba(255,255,255,0.08)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 7, padding: '5px 6px', fontSize: 11 };
  return (
    <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }} data-testid="lobby">
      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#fbbf24' }}>PROPOSITIONS DU CEO</div>
      {(snap?.hireRequests ?? []).length === 0 && <div style={{ fontSize: 11, color: '#64748b' }}>Personne n’attend au lobby.</div>}
      {(snap?.hireRequests ?? []).map((h) => (
        <div key={h.id} style={{ border: '1px solid rgba(251,191,36,0.4)', borderRadius: 10, padding: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>
            {h.kind === 'hire' ? 'Embaucher' : 'Laisser partir'} {h.name} · {h.repoId}
          </div>
          <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 2 }}>{h.reason}</div>
          <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{[h.cli, h.model, h.host].filter(Boolean).join(' · ')}</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button onClick={() => void commands.approveHire(h.id).then(() => pushToast(`${h.name} : décision appliquée`), () => {})} style={{ background: '#34d399', border: 'none', borderRadius: 7, padding: '5px 10px', fontWeight: 800, cursor: 'pointer', fontSize: 11 }}>
              Approuver
            </button>
            <button onClick={() => void commands.rejectHire(h.id).catch(() => {})} style={{ background: 'rgba(255,255,255,0.1)', color: '#e2e8f0', border: 'none', borderRadius: 7, padding: '5px 10px', fontWeight: 800, cursor: 'pointer', fontSize: 11 }}>
              Refuser
            </button>
          </div>
        </div>
      ))}
      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#5eead4', marginTop: 6 }}>EMBAUCHER DIRECTEMENT</div>
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom (vide = choisi par le bureau)" style={sel} />
      <select value={target} onChange={(e) => setRepoId(e.target.value)} style={sel}>
        {floors.map((f) => (
          <option key={f.repoId} value={f.repoId}>
            Étage {f.floor} · {f.repoId}
          </option>
        ))}
      </select>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
        <select value={cli} onChange={(e) => setCli(e.target.value)} style={sel}>
          <option value="claude">Claude Code</option>
          <option value="codex">Codex</option>
          <option value="opencode">OpenCode</option>
        </select>
        <select value={effort} onChange={(e) => setEffort(e.target.value)} style={sel}>
          <option value="">effort par défaut</option>
          {['low', 'medium', 'high', 'xhigh', 'max'].map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <select value={host} onChange={(e) => setHost(e.target.value)} style={sel}>
          <option value="local">local</option>
          <option value="box">cloud (Box)</option>
        </select>
      </div>
      <button
        disabled={!target}
        onClick={() => void commands.hire(target, { name, cli, effort, host }).then(() => pushToast(`Embauche lancée sur ${target}`), () => {})}
        style={{ background: '#f59e0b', border: 'none', borderRadius: 8, padding: '7px 10px', fontWeight: 800, cursor: 'pointer', fontSize: 11.5 }}
      >
        Recruter au pupitre
      </button>
    </div>
  );
};
