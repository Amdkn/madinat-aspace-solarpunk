// The Grand Souk = the BD01 catalogue, whole (S2.2, F-21): each stall is an offer MKT-01..06, each with its 4 tiers,
// the capabilities that produce it and the 8 domains it serves. A tier's "Réserver" opens the landing (/offre).
// The old villa blueprints stay below, labelled SIMULÉ (they build decor, not a business).
import React, { useState } from 'react';
import { solarpunkAudio } from '../../audio/solarpunkAudio';
import { CAPABILITIES, COMMON_RULES, DOMAINS, OFFERS, TIERS, type TierId } from '../../data/bd01Catalogue';
import { MARKETPLACE_BLUEPRINTS } from '../../data/madinatOntology';
import { useWorldStore } from '../../store/useWorldStore';

export const SoukCatalogue: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [offerId, setOfferId] = useState(OFFERS[0].id);
  const [showVillas, setShowVillas] = useState(false);
  const deployedBlueprints = useWorldStore((s) => s.deployedBlueprints);
  const deployBlueprint = useWorldStore((s) => s.deployBlueprint);
  const offer = OFFERS.find((o) => o.id === offerId)!;
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(2,6,23,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(6px)' }}>
      <div
        data-testid="souk-catalogue"
        onClick={(e) => e.stopPropagation()}
        style={{ width: 1120, maxWidth: '96vw', maxHeight: '92vh', overflowY: 'auto', background: '#0f172a', border: '1px solid #d4a24c', borderRadius: 18, padding: 22, color: '#f8fafc' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: '#fbbf24', fontWeight: 800, letterSpacing: 1 }}>GRAND SOUK · CATALOGUE BD01 V1.0 · ENT-001 A’SPACE MARKETPLACE</div>
            <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>6 offres × 4 paliers × 8 capacités × 8 domaines</h2>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>Les domaines expriment le besoin, les capacités fabriquent, les offres se vendent.</div>
          </div>
          <button onClick={onClose} style={{ background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: '1px solid rgba(255,255,255,0.16)', borderRadius: 8, padding: '7px 12px', fontWeight: 700, cursor: 'pointer' }}>
            ✕ Fermer
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8, marginTop: 16 }}>
          {OFFERS.map((o) => (
            <button
              key={o.id}
              data-testid="souk-stall"
              onClick={() => {
                setOfferId(o.id);
                solarpunkAudio.playChime(false);
              }}
              style={{
                textAlign: 'left',
                padding: 10,
                borderRadius: 12,
                cursor: 'pointer',
                border: `2px solid ${o.id === offerId ? o.color : 'rgba(255,255,255,0.1)'}`,
                background: o.id === offerId ? `${o.color}22` : 'rgba(255,255,255,0.03)',
                color: '#f8fafc',
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 800, color: o.color }}>{o.id}</div>
              <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 2 }}>{o.name}</div>
              <div style={{ fontSize: 10.5, color: '#cbd5e1', marginTop: 3 }}>« {o.promise} »</div>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 14, padding: 14, borderRadius: 14, border: `1px solid ${offer.color}`, background: 'rgba(255,255,255,0.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 13, color: '#e2e8f0', maxWidth: 640 }}>
              <strong style={{ color: offer.color }}>Résultat rêvé · </strong>
              {offer.dream}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Modèle : {offer.model} · Capacités :{' '}
              {offer.capabilities.map((c) => {
                const cap = CAPABILITIES.find((x) => x.id === c)!;
                return (
                  <span key={c} title={cap.dept} style={{ marginLeft: 4, padding: '1px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.08)', color: '#f8fafc' }}>
                    {c} {cap.name}
                  </span>
                );
              })}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 12 }}>
            {TIERS.map((t) => (
              <div key={t.id} data-testid="souk-tier" style={{ padding: 12, borderRadius: 12, background: '#020617', border: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: offer.color }}>{t.name}</div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>
                  {t.monthly}
                  {t.id !== 'platform' && <span style={{ fontSize: 11, color: '#94a3b8' }}> /mois · {t.yearly}/an</span>}
                </div>
                <div style={{ fontSize: 11.5, color: '#cbd5e1', flex: 1 }}>{offer.tiers[t.id as TierId]}</div>
                <div style={{ fontSize: 10, color: '#64748b' }}>{t.forWhom}</div>
                <a
                  href={`/offre?offre=${offer.id}&palier=${t.id}`}
                  style={{ textAlign: 'center', background: offer.color, color: '#0f172a', borderRadius: 8, padding: '6px 8px', fontWeight: 800, fontSize: 11.5, textDecoration: 'none' }}
                >
                  Réserver
                </a>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 10 }}>Exclu : {offer.excluded}</div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 12, marginTop: 12 }}>
          <div style={{ fontSize: 11, color: '#cbd5e1', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.03)' }}>
            <div style={{ fontWeight: 800, color: '#fbbf24', marginBottom: 4 }}>Règles communes (Grand Slam Offer)</div>
            {COMMON_RULES.map((r) => (
              <div key={r}>· {r}</div>
            ))}
          </div>
          <div style={{ fontSize: 11, color: '#cbd5e1', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.03)' }}>
            <div style={{ fontWeight: 800, color: '#5eead4', marginBottom: 4 }}>64 contrats de service · 8 domaines × 8 capacités</div>
            <div style={{ display: 'grid', gridTemplateColumns: `60px repeat(8, 1fr)`, gap: 2, fontSize: 9.5 }}>
              <span />
              {CAPABILITIES.map((c) => (
                <span key={c.id} title={c.name} style={{ textAlign: 'center', color: '#94a3b8' }}>
                  {c.id.slice(4)}
                </span>
              ))}
              {DOMAINS.map((d) => (
                <React.Fragment key={d}>
                  <span style={{ color: '#94a3b8' }}>{d}</span>
                  {CAPABILITIES.map((c) => (
                    <span key={c.id} title={`${d} × ${c.id} ${c.name} → ${c.offer}`} style={{ height: 12, borderRadius: 2, background: offer.capabilities.includes(c.id) ? offer.color : 'rgba(255,255,255,0.08)' }} />
                  ))}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>

        <button onClick={() => setShowVillas((v) => !v)} style={{ marginTop: 12, background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: 11 }}>
          {showVillas ? '▾' : '▸'} Villas de démonstration (décor, SIMULÉ)
        </button>
        {showVillas && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 6 }}>
            {MARKETPLACE_BLUEPRINTS.map((bp) => {
              const built = deployedBlueprints.includes(bp.id);
              return (
                <button
                  key={bp.id}
                  disabled={built}
                  onClick={() => deployBlueprint(bp.id)}
                  style={{ padding: 8, borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)', background: built ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.04)', color: '#e2e8f0', fontSize: 11, cursor: built ? 'default' : 'pointer' }}
                >
                  {bp.title} {built ? '✓' : '→ villa'} <span style={{ color: '#fbbf24', fontSize: 9 }}>SIMULÉ</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
