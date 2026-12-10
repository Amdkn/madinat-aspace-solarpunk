// /offre (S5.1, F-50): the public landing of the "Pavillon Madinat" — MKT-03 (a team of agents) + MKT-02 (the
// company in a box), sold on BD01's four tiers. The form records an interest on the founder's own gateway
// (POST /api/interest, written to interests.jsonl and receipted on the tape). Nothing is charged here.
import React, { useMemo, useState } from 'react';
import { COMMON_RULES, OFFERS, PAVILLON_OFFER, TIERS, type TierId } from '../../data/bd01Catalogue';

/** What the pavillon gives at each tier: MKT-03's agents inside MKT-02's company, shown as a Madinat pavillon. */
const PAVILLON_TIERS: Record<TierId, { agents: string; company: string; city: string }> = {
  basic: { agents: '1 agent exécutant pré-configuré', company: '1 blueprint modèle + finances en lecture', city: '1 pavillon, votre agent à son pupitre, son terminal en direct' },
  pro: { agents: '3 agents exécutants + 1 agent manager', company: 'Blueprint 10 couches personnalisé + 5 SOP automatisées', city: 'Kanban, QA et Gong d’Or : vous ne validez que ce qui est prouvé' },
  plus: { agents: '8 agents, un par département', company: 'Parcours STG-01 → STG-04 accompagné, SOP sans plafond pratique', city: 'Les 8 pavillons de la Cité ouverts, Mission Control et scorecard 12WY' },
  platform: { agents: 'Votre propre catalogue d’agents et de rôles', company: 'Entreprise clé en main, qui vous appartient', city: 'Votre Cité à vous, sur votre serveur (souveraine)' },
};

export const OffrePage: React.FC = () => {
  const q = new URLSearchParams(window.location.search);
  const initialTier = (TIERS.find((t) => t.id === q.get('palier'))?.id ?? 'pro') as TierId;
  const fromOffer = OFFERS.find((o) => o.id === q.get('offre')) ?? null;
  const [tier, setTier] = useState<TierId>(initialTier);
  const [company, setCompany] = useState('');
  const [contact, setContact] = useState('');
  const [note, setNote] = useState(fromOffer && !PAVILLON_OFFER.offers.includes(fromOffer.id as 'MKT-03') ? `Vu au Grand Souk : ${fromOffer.id} ${fromOffer.name}` : '');
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [error, setError] = useState('');
  const offers = useMemo(() => PAVILLON_OFFER.offers.map((id) => OFFERS.find((o) => o.id === id)!), []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      const r = await fetch('/api/interest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tier, company, contact, note }) });
      const body = (await r.json().catch(() => null)) as { error?: string } | null;
      if (!r.ok) throw new Error(body?.error ?? `${r.status}`);
      setState('ok');
    } catch (err) {
      setError(String((err as Error).message ?? err));
      setState('error');
    }
  };

  return (
    <div data-testid="offre" style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#0b1220 0%,#14233f 60%,#3b2a12 100%)', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '36px 20px 60px' }}>
        <div style={{ fontSize: 12, color: '#fbbf24', fontWeight: 800, letterSpacing: 1.5 }}>A’SPACE MARKETPLACE · {PAVILLON_OFFER.offers.join(' + ')}</div>
        <h1 style={{ fontSize: 44, lineHeight: 1.08, margin: '10px 0 12px', fontWeight: 900 }}>{PAVILLON_OFFER.name}</h1>
        <p style={{ fontSize: 20, color: '#cbd5e1', maxWidth: 760 }}>
          Votre entreprise devient un pavillon de la Cité. Des agents y travaillent pour de vrai, à leur pupitre, terminal ouvert. Vous voyez tout, vous ne validez que ce qui est prouvé, d’un coup de Gong.
        </p>
        <div style={{ display: 'flex', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
          <a href="#paliers" style={cta('#fbbf24')}>
            Voir les paliers
          </a>
          <a href="#demande" style={cta('transparent', '#fbbf24')}>
            Demander mon pavillon
          </a>
        </div>

        <video data-testid="offre-video" src="/media/madinat-demo.webm" controls muted playsInline poster="/media/madinat-demo.png" style={{ width: '100%', marginTop: 28, borderRadius: 16, border: '1px solid #334155', background: '#020617' }} />
        <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>Démonstration enregistrée sur la Cité en direct, branchée à un bureau Cubefarm en mode démo.</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 14, marginTop: 30 }}>
          {offers.map((o) => (
            <div key={o.id} style={{ ...panel, borderColor: o.color }}>
              <div style={{ color: o.color, fontWeight: 900, fontSize: 12 }}>{o.id}</div>
              <div style={{ fontWeight: 900, fontSize: 20 }}>{o.name}</div>
              <div style={{ color: '#cbd5e1', marginTop: 4 }}>« {o.promise} »</div>
              <div style={{ color: '#94a3b8', fontSize: 14, marginTop: 8 }}>{o.dream}</div>
              <div style={{ color: '#64748b', fontSize: 12.5, marginTop: 8 }}>Hors périmètre : {o.excluded}</div>
            </div>
          ))}
        </div>

        <h2 id="paliers" style={{ fontSize: 28, marginTop: 40 }}>
          Quatre paliers
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(230px,1fr))', gap: 12 }}>
          {TIERS.map((t) => (
            <button
              key={t.id}
              data-testid="offre-tier"
              onClick={() => {
                setTier(t.id);
                document.getElementById('demande')?.scrollIntoView({ behavior: 'smooth' });
              }}
              style={{ ...panel, textAlign: 'left', cursor: 'pointer', color: '#f8fafc', borderColor: tier === t.id ? '#fbbf24' : '#334155', background: tier === t.id ? 'rgba(251,191,36,0.08)' : panel.background }}
            >
              <div style={{ fontWeight: 900, fontSize: 18 }}>{t.name}</div>
              <div style={{ fontSize: 24, fontWeight: 900, color: '#fbbf24', marginTop: 4 }}>
                {t.monthly}
                {t.monthly !== 'Sur devis' && <span style={{ fontSize: 13, color: '#94a3b8' }}> / mois</span>}
              </div>
              <div style={{ fontSize: 12.5, color: '#94a3b8' }}>{t.yearly !== 'Sur devis' ? `ou ${t.yearly} / an` : ''}</div>
              <div style={{ fontSize: 13, color: '#cbd5e1', marginTop: 8 }}>{t.forWhom}</div>
              <ul style={{ fontSize: 13.5, paddingLeft: 18, marginTop: 8, lineHeight: 1.5 }}>
                <li>🤖 {PAVILLON_TIERS[t.id].agents}</li>
                <li>🏛 {PAVILLON_TIERS[t.id].company}</li>
                <li>🌇 {PAVILLON_TIERS[t.id].city}</li>
              </ul>
            </button>
          ))}
        </div>

        <div style={{ ...panel, marginTop: 20 }}>
          <div style={{ fontWeight: 900 }}>Règles communes à toutes les offres</div>
          <ul style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.7, paddingLeft: 18, marginTop: 6 }}>
            {COMMON_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <h2 id="demande" style={{ fontSize: 28, marginTop: 40 }}>
          Demander mon pavillon
        </h2>
        {state === 'ok' ? (
          <div data-testid="offre-ok" style={{ ...panel, borderColor: '#4ade80', fontSize: 16 }}>
            ✅ Demande enregistrée pour le palier <b>{TIERS.find((t) => t.id === tier)!.name}</b>. Le fondateur vous recontacte à l’adresse indiquée. Rien n’a été facturé.
          </div>
        ) : (
          <form onSubmit={submit} style={{ ...panel, display: 'grid', gap: 10, maxWidth: 640 }}>
            <label style={lbl}>
              Palier
              <select data-testid="offre-tier-select" value={tier} onChange={(e) => setTier(e.target.value as TierId)} style={field}>
                {TIERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.monthly}
                  </option>
                ))}
              </select>
            </label>
            <label style={lbl}>
              Entreprise
              <input data-testid="offre-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={120} style={field} placeholder="Nom de votre entreprise" />
            </label>
            <label style={lbl}>
              Contact (requis)
              <input data-testid="offre-contact" required value={contact} onChange={(e) => setContact(e.target.value)} maxLength={160} style={field} placeholder="E-mail ou téléphone" />
            </label>
            <label style={lbl}>
              Ce que vos agents devraient faire
              <textarea data-testid="offre-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={4} style={field} />
            </label>
            <button data-testid="offre-submit" disabled={state === 'sending'} style={{ ...cta('#fbbf24'), border: 'none', cursor: 'pointer' }}>
              {state === 'sending' ? 'Envoi…' : 'Envoyer ma demande'}
            </button>
            {state === 'error' && <div style={{ color: '#f87171' }}>La demande n’a pas pu être enregistrée ({error}). Ce site doit être servi par la passerelle Madinat.</div>}
            <div style={{ fontSize: 12, color: '#64748b' }}>Vos coordonnées restent sur le serveur du fondateur ; elles ne sont transmises à aucun tiers.</div>
          </form>
        )}
        <div style={{ marginTop: 40, fontSize: 13, color: '#64748b' }}>
          <a href="/" style={{ color: '#fbbf24' }}>
            Entrer dans la Cité →
          </a>
        </div>
      </div>
    </div>
  );
};

const panel: React.CSSProperties = { background: 'rgba(15,23,42,0.75)', border: '1px solid #334155', borderRadius: 16, padding: 16 };
const lbl: React.CSSProperties = { display: 'grid', gap: 4, fontSize: 13, color: '#cbd5e1', fontWeight: 700 };
const field: React.CSSProperties = { padding: 10, borderRadius: 10, border: '1px solid #334155', background: '#0b1220', color: '#f8fafc', fontSize: 15, fontFamily: 'inherit' };
const cta = (bg: string, fg = '#0f172a'): React.CSSProperties => ({ display: 'inline-block', padding: '12px 20px', borderRadius: 12, background: bg, color: fg, fontWeight: 900, fontSize: 16, textDecoration: 'none', border: `2px solid ${fg === '#0f172a' ? bg : fg}` });

export default OffrePage;
