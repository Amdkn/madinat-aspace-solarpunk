// Sign-in (review finding 1): once MADINAT_PASSWORD is set, every /api, /cf and websocket call needs the session
// cookie that /api/login gives. Shown instead of the city (or /lite) until then; /offre stays public.
import React, { useState } from 'react';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await fetch('/api/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, name: name.trim() || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (r?.ok) return window.location.reload();
    const j = (await r?.json().catch(() => null)) as { error?: string } | null;
    setError(j?.error ?? 'passerelle injoignable');
  };
  const field: React.CSSProperties = { padding: '10px 12px', borderRadius: 8, border: '1px solid #475569', background: '#0f172a', color: '#f8fafc', fontSize: 15 };
  return (
    <div data-testid="login" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'radial-gradient(circle at 30% 20%, #1e293b, #020617)', fontFamily: 'system-ui, sans-serif' }}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 320, padding: 24, borderRadius: 16, background: 'rgba(15,23,42,0.9)', border: '1px solid #f59e0b' }}>
        <b style={{ color: '#fbbf24', fontSize: 18 }}>Madinat · connexion</b>
        <span style={{ color: '#94a3b8', fontSize: 13 }}>Cette Cité pilote de vrais agents : le mot de passe est celui de la passerelle.</span>
        <input data-testid="login-name" style={field} placeholder="Ton nom (affiché aux visiteurs)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <input data-testid="login-password" style={field} type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required />
        <button data-testid="login-submit" disabled={busy} style={{ padding: '10px 12px', borderRadius: 8, border: 'none', background: '#f59e0b', color: '#1c1917', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
          {busy ? '…' : 'Entrer'}
        </button>
        {error && <span data-testid="login-error" style={{ color: '#f87171', fontSize: 13 }}>{error}</span>}
      </form>
    </div>
  );
}
