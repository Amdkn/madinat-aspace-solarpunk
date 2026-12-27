// Presence UI (P4, F-41): who is in Madinat right now, proximity voice, a chat line and the shared whiteboard.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  clearBoard,
  sendChat,
  sendStroke,
  setVoice,
  type Stroke,
  usePresence,
} from "../../orchestrator/presence";
import { useWorldStore } from "../../store/useWorldStore";

const zoneLabel = (z: string) =>
  z === "city"
    ? "dans la Cité"
    : z.startsWith("pavillon:")
      ? `pavillon ${z.slice(9)}`
      : z.startsWith("portail:")
        ? `portail ${z.slice(8)}`
        : z;

export const PresenceChip: React.FC = () => {
  const connected = usePresence((s) => s.connected);
  const visitors = usePresence((s) => s.visitors);
  const voiceOn = usePresence((s) => s.voiceOn);
  const [open, setOpen] = useState(false);
  if (!connected) return null;
  const n = Object.keys(visitors).length;
  return (
    <>
      <button
        data-testid="presence-chip"
        onClick={() => setOpen((o) => !o)}
        title="Présence, voix et tableau blanc"
        style={{
          background: "rgba(167,139,250,0.16)",
          border: "1px solid #a78bfa",
          color: "#ddd6fe",
          padding: "3px 8px",
          borderRadius: 7,
          fontSize: 11,
          fontWeight: 800,
          cursor: "pointer",
          whiteSpace: "nowrap",
        }}
      >
        👥 {n}
        {voiceOn ? " · 🎙" : ""}
      </button>
      {/* Portal: the HUD bar clips its children (overflow + backdrop filter), a fixed panel inside it was invisible. */}
      {open && createPortal(<PresencePanel onClose={() => setOpen(false)} />, document.body)}
    </>
  );
};

const PresencePanel: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { visitors, you, voiceOn, chat, speaking } = usePresence();
  const [text, setText] = useState("");
  const [board, setBoard] = useState(false);
  return (
    <div
      data-testid="presence-panel"
      style={{
        position: "fixed",
        top: 64,
        right: 16,
        width: 330,
        zIndex: 58,
        background: "rgba(12,16,30,0.96)",
        border: "1px solid #a78bfa",
        borderRadius: 14,
        padding: 14,
        color: "#f8fafc",
        fontSize: 12.5,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <b>👥 Présents dans Madinat</b>
        <button onClick={onClose} style={xBtn}>
          ✕
        </button>
      </div>
      <div
        style={{
          marginTop: 8,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
        data-testid="presence-list"
      >
        {Object.values(visitors).map((v) => (
          <div
            key={v.id}
            style={{ display: "flex", gap: 6, alignItems: "center" }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 9,
                background: v.color,
              }}
            />
            <span style={{ fontWeight: 700 }}>
              {v.name}
              {v.id === you ? " (toi)" : ""}
            </span>
            <span style={{ color: "#94a3b8" }}>{zoneLabel(v.zone)}</span>
            {speaking[v.id] && <span title="voix reçue">🔊</span>}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 10 }}>
        <button
          data-testid="voice-toggle"
          onClick={async () => {
            const err = await setVoice(!voiceOn);
            if (err) useWorldStore.getState().pushToast(`🎙 ${err}`);
          }}
          style={{
            ...btn,
            background: voiceOn ? "#ef4444" : "rgba(167,139,250,0.16)",
          }}
        >
          {voiceOn ? "🔇 Couper la voix" : "🎙 Voix de proximité"}
        </button>
        <button
          data-testid="board-open"
          onClick={() => setBoard(true)}
          style={btn}
        >
          🖊 Tableau blanc
        </button>
      </div>
      <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>
        Voix pair à pair (WebRTC) : pleine à 8 m, muette au-delà de 60 m ou dans
        une autre zone.
      </div>
      <div
        style={{
          marginTop: 10,
          maxHeight: 150,
          overflowY: "auto",
          background: "rgba(255,255,255,0.03)",
          borderRadius: 8,
          padding: 6,
        }}
        data-testid="presence-chat"
      >
        {chat.length === 0 && (
          <div style={{ color: "#64748b" }}>Pas encore de message.</div>
        )}
        {chat.map((c, i) => (
          <div key={i}>
            <b>{c.from}</b> : {c.text}
          </div>
        ))}
      </div>
      <input
        data-testid="presence-say"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") return e.currentTarget.blur();
          e.stopPropagation();
          if (e.key === "Enter" && text.trim()) {
            sendChat(text.trim());
            setText("");
          }
        }}
        placeholder="Dire quelque chose à tous… [Entrée]"
        style={{
          width: "100%",
          marginTop: 6,
          background: "#0b1220",
          color: "#f8fafc",
          border: "1px solid rgba(255,255,255,0.2)",
          borderRadius: 8,
          padding: 6,
        }}
      />
      {board && <Whiteboard onClose={() => setBoard(false)} />}
    </div>
  );
};

const COLORS = [
  "#0f172a",
  "#dc2626",
  "#16a34a",
  "#2563eb",
  "#d97706",
  "#7c3aed",
];

export const Whiteboard: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const strokes = usePresence((s) => s.strokes);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState(COLORS[0]);
  const drawing = useRef<number[] | null>(null);

  const paint = (list: Stroke[], live: number[] | null) => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    g.fillStyle = "#fffdf7";
    g.fillRect(0, 0, c.width, c.height);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.lineWidth = 3;
    const line = (color: string, pts: number[]) => {
      if (pts.length < 4) return;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(pts[0] * c.width, pts[1] * c.height);
      for (let i = 2; i < pts.length; i += 2)
        g.lineTo(pts[i] * c.width, pts[i + 1] * c.height);
      g.stroke();
    };
    for (const s of list) line(s.color, s.points);
    if (live) line(color, live);
  };
  useEffect(() => paint(strokes, drawing.current));

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      +((e.clientX - r.left) / r.width).toFixed(4),
      +((e.clientY - r.top) / r.height).toFixed(4),
    ];
  };
  // Portal: the HUD bar has a backdrop filter, which would trap a fixed overlay inside it.
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 64,
        background: "rgba(2,6,23,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        data-testid="whiteboard"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#1e293b",
          borderRadius: 14,
          padding: 12,
          border: "1px solid #a78bfa",
        }}
      >
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          <b style={{ color: "#f8fafc" }}>🖊 Tableau blanc partagé</b>
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              style={{
                width: 20,
                height: 20,
                borderRadius: 20,
                background: c,
                border: c === color ? "3px solid #f8fafc" : "1px solid #475569",
                cursor: "pointer",
              }}
            />
          ))}
          <button
            onClick={() => void clearBoard()}
            style={{ ...btn, marginLeft: "auto" }}
          >
            Effacer pour tous
          </button>
          <button onClick={onClose} style={xBtn}>
            ✕
          </button>
        </div>
        <canvas
          ref={canvas}
          data-testid="whiteboard-canvas"
          width={960}
          height={560}
          style={{
            width: 960,
            maxWidth: "88vw",
            aspectRatio: "960 / 560",
            borderRadius: 8,
            cursor: "crosshair",
            touchAction: "none",
          }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = at(e);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            drawing.current.push(...at(e));
            paint(strokes, drawing.current);
          }}
          onPointerUp={() => {
            const pts = drawing.current;
            drawing.current = null;
            if (pts && pts.length >= 4) sendStroke(color, pts.slice(0, 3998));
          }}
        />
      </div>
    </div>,
    document.body,
  );
};

const btn: React.CSSProperties = {
  padding: "6px 10px",
  borderRadius: 8,
  fontWeight: 800,
  fontSize: 12,
  cursor: "pointer",
  border: "1px solid rgba(255,255,255,0.2)",
  background: "rgba(255,255,255,0.08)",
  color: "#f8fafc",
};
const xBtn: React.CSSProperties = {
  background: "transparent",
  border: "none",
  color: "#e2e8f0",
  fontSize: 16,
  cursor: "pointer",
};
