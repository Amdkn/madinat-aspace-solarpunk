// Architect mode, for real (S3.4, F-33): what you sketch in the city becomes an issue on the Madinat floor, so an
// agent builds it in the repository. The decor structure stays a preview; the issue is the real order.
import React, { useState } from 'react';
import { commands } from '../../orchestrator/commands';
import { useOrchestrator } from '../../orchestrator/useOrchestrator';
import { useWorldStore } from '../../store/useWorldStore';

const MADINAT_REPO = 'Amdkn/madinat-aspace-solarpunk';

export const ArchitectToIssue: React.FC = () => {
  const snap = useOrchestrator((s) => s.snapshot);
  const structures = useWorldStore((s) => s.spawnedStructures);
  const [text, setText] = useState('');
  const [done, setDone] = useState<string | null>(null);
  if (!snap || snap.source === 'simulated' || !snap.floors.length) return null;
  const floor = snap.floors.find((f) => f.repoId === MADINAT_REPO) ?? snap.floors.slice().sort((a, b) => a.floor - b.floor)[0];
  const last = structures[structures.length - 1] ?? null;
  const submit = async () => {
    const want = text.trim() || (last ? `Ajouter « ${last.label} » à la Cité` : '');
    if (!want) return;
    const where = last ? `\n\nEsquisse posée en jeu : ${last.kind} « ${last.label} » à x=${last.position[0].toFixed(1)}, z=${last.position[2].toFixed(1)} (rotation ${last.rotationY.toFixed(2)} rad).` : '';
    try {
      const r = await commands.createIssue(floor.repoId, want.slice(0, 120), `Demande du fondateur depuis le mode Architecte de Madinat.${where}\n\n${text.trim()}`);
      setDone(`#${r.number} sur ${floor.repoId}`);
      setText('');
      useWorldStore.getState().pushToast(`📮 Issue #${r.number} créée sur l’étage ${floor.floor} (${floor.repoId})`);
    } catch {
      /* toast already shown */
    }
  };
  return (
    <div data-testid="architect-issue" style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
      <div style={{ fontSize: 11, color: '#4ade80', fontWeight: 800 }}>
        LIVE · en faire une vraie demande à l’étage {floor.floor} ({floor.repoId}
        {floor.repoId !== MADINAT_REPO ? ', démo' : ''})
      </div>
      <textarea
        data-testid="architect-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur();
          else e.stopPropagation();
        }}
        rows={2}
        placeholder={last ? `Ex. : « ${last.label} » avec un toit végétal` : 'Décris ce qu’il faut construire…'}
        style={{ width: '100%', marginTop: 6, background: '#0b1220', color: '#f8fafc', border: '1px solid #14b8a6', borderRadius: 8, padding: 6, resize: 'none', fontSize: 12 }}
      />
      <button
        data-testid="architect-submit"
        onClick={() => void submit()}
        disabled={!text.trim() && !last}
        style={{ marginTop: 6, width: '100%', padding: '8px 10px', borderRadius: 10, border: '1px solid #4ade80', background: 'rgba(74,222,128,0.14)', color: '#bbf7d0', fontWeight: 800, cursor: 'pointer' }}
      >
        📮 Créer l’issue (reçu R10)
      </button>
      {done && <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 4 }}>Créée : {done}</div>}
    </div>
  );
};
