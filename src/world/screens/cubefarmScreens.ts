// Screens painted the way Cubefarm paints its office (leonvanzyl/cubefarm @157efde, client/src/world/draw.ts,
// MIT License, Copyright (c) 2026 Leon van Zyl — see THIRD_PARTY_NOTICES.md). Ported, not imported: Madinat keeps
// its own data model; these painters read an agent's real terminal lines and a floor's real board.

import type { MadinatAgent, MadinatFloor } from '../../orchestrator/port.ts';
import type { AgentLive, LogLine } from '../../orchestrator/agentLogs.ts';

export const MONO = '"JetBrains Mono", Consolas, "Cascadia Mono", monospace';
export const SANS = 'Fredoka, "Segoe UI", system-ui, sans-serif';

const TERM: Record<string, string> = {
  bg: '#1b1b29',
  bar: '#2a2a3d',
  text: '#e8e8f2',
  tool: '#8be9fd',
  result: '#8d8da8',
  system: '#bd93f9',
  error: '#ff6b6b',
  manager: '#ffb86c',
  done: '#50fa7b',
  thinking: '#f1fa8c',
};
const SPINNER = ['·', '✢', '✳', '✶', '✻', '✽', '✻', '✶', '✳', '✢'];
const VERBS = ['Crafting', 'Pondering', 'Tinkering', 'Brewing', 'Noodling', 'Scheming', 'Assembling', 'Percolating'];

export function toolVerb(tool: string | null): string {
  if (!tool) return '';
  if (tool.startsWith('mcp__playwright__')) return 'Browsing';
  if (tool === 'Bash' || tool === 'PowerShell') return 'Running';
  if (tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') return 'Editing';
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob') return 'Reading';
  if (tool === 'WebFetch' || tool === 'WebSearch') return 'Researching';
  return tool;
}

function titleBar(ctx: CanvasRenderingContext2D, w: number, title: string) {
  const barH = 30;
  ctx.fillStyle = TERM.bar;
  ctx.fillRect(0, 0, w, barH);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(18 + i * 20, barH / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = '#b8b8cc';
  ctx.font = `600 14px ${MONO}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 84, barH / 2 + 1, w - 96);
  return barH;
}

/** An agent's monitor: its real terminal lines, newest at the bottom, and a spinner with the tool it is using. */
export function drawAgentTerminal(ctx: CanvasRenderingContext2D, w: number, h: number, agent: MadinatAgent, lines: LogLine[], live: AgentLive | undefined, now: number) {
  ctx.fillStyle = TERM.bg;
  ctx.fillRect(0, 0, w, h);
  const job =
    agent.status === 'idle'
      ? 'idle'
      : agent.role === 'ceo'
        ? 'running the company'
        : agent.prNumber
          ? `PR #${agent.prNumber}`
          : agent.issueNumber
            ? `issue #${agent.issueNumber}`
            : agent.status;
  const program = agent.cli || 'claude';
  const barH = titleBar(ctx, w, `${agent.name.toLowerCase()}@${agent.role === 'ceo' ? 'hq' : 'swarm'} — ${job} — ${program}`);

  if (agent.status === 'idle' && lines.length <= 1) {
    drawScreensaver(ctx, 0, barH, w, h - barH, agent.name, agent.role === 'ceo', now);
    return;
  }

  const fontSize = 14;
  const lh = 17;
  ctx.font = `${fontSize}px ${MONO}`;
  const charW = ctx.measureText('M').width;
  const cols = Math.max(10, Math.floor((w - 20) / charW));
  const busy = agent.status === 'working' || agent.status === 'preparing';
  const footer = busy ? 28 : 8;
  const maxRows = Math.floor((h - barH - 10 - footer) / lh);
  const rows: { text: string; kind: string }[] = [];
  for (let i = lines.length - 1; i >= 0 && rows.length < maxRows; i--) {
    const l = lines[i];
    const text = l.text || ' ';
    const chunks: string[] = [];
    for (let p = 0; p < text.length; p += cols) chunks.push(text.slice(p, p + cols));
    for (let c = chunks.length - 1; c >= 0 && rows.length < maxRows; c--) rows.unshift({ text: chunks[c], kind: l.kind });
  }
  if (!rows.length) rows.push({ text: '(en attente des premières lignes du terminal…)', kind: 'result' });
  let y = barH + 10 + lh / 2;
  for (const r of rows) {
    if (r.kind === 'tool' && r.text.startsWith('⏺')) {
      ctx.fillStyle = TERM.done;
      ctx.fillText('⏺', 10, y);
      ctx.fillStyle = TERM.tool;
      ctx.fillText(r.text.slice(1), 10 + charW, y);
    } else if (r.kind === 'text' && r.text.startsWith('●')) {
      ctx.fillStyle = '#ffffff';
      ctx.fillText('●', 10, y);
      ctx.fillStyle = TERM.text;
      ctx.fillText(r.text.slice(1), 10 + charW, y);
    } else {
      ctx.fillStyle = TERM[r.kind] ?? TERM.text;
      ctx.fillText(r.text, 10, y);
    }
    y += lh;
  }
  if (busy) {
    const frame = Math.floor(now / 120) % SPINNER.length;
    const verb = agent.status === 'preparing' ? (live?.currentTool ?? 'Setting up worktree') : toolVerb(live?.currentTool ?? null) || VERBS[Math.floor(now / 6000) % VERBS.length];
    const secs = live?.startedAt ? Math.max(0, Math.floor((Date.now() - live.startedAt) / 1000)) : 0;
    ctx.fillStyle = '#ff9e64';
    ctx.font = `600 ${fontSize}px ${MONO}`;
    ctx.fillText(`${SPINNER[frame]} ${verb}… (${Math.floor(secs / 60)}m ${secs % 60}s)`, 10, h - 14);
  }
}

function drawScreensaver(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, name: string, ceo: boolean, now: number) {
  const t = now / 1000;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#26264a');
  g.addColorStop(1, '#3b2a55');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const bx = x + w / 2 + Math.sin(t * 0.7) * w * 0.25;
  const by = y + h / 2 + Math.cos(t * 0.9) * h * 0.18;
  ctx.textAlign = 'center';
  ctx.font = `64px ${SANS}`;
  ctx.fillStyle = '#ffd6a5';
  ctx.fillText('✻', bx, by - 20);
  ctx.font = `600 26px ${SANS}`;
  ctx.fillText(`${name} est libre`, bx, by + 34);
  ctx.fillStyle = '#b8b8dd';
  ctx.font = `18px ${SANS}`;
  ctx.fillText(ceo ? 'réfléchit à l’entreprise…' : 'attend du travail…', bx, by + 62);
  ctx.textAlign = 'left';
}

/** A desk with no live agent: says so, and how to bring real agents in. Nothing invented. */
export function drawVacantScreen(ctx: CanvasRenderingContext2D, w: number, h: number, accent: string) {
  ctx.fillStyle = TERM.bg;
  ctx.fillRect(0, 0, w, h);
  const barH = titleBar(ctx, w, 'pupitre libre — aucun agent branché');
  ctx.fillStyle = accent;
  ctx.fillRect(0, barH, 6, h - barH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8e8f2';
  ctx.font = `600 28px ${SANS}`;
  ctx.fillText('Pas encore d’agent à ce pupitre', w / 2, h / 2 - 30);
  ctx.fillStyle = '#b8b8dd';
  ctx.font = `18px ${SANS}`;
  ctx.fillText('Branchez un bureau Cubefarm :', w / 2, h / 2 + 10);
  ctx.fillStyle = TERM.tool;
  ctx.font = `16px ${MONO}`;
  ctx.fillText('?orchestrator=cubefarm&cubefarm=ws://hôte:4317/ws', w / 2, h / 2 + 40);
  ctx.textAlign = 'left';
}

// ---------- the floor's Kanban whiteboard (Cubefarm's columns) ----------

const COLS = [
  { key: 'backlog', title: '📋 Backlog', chip: '#ffd166', note: '#fff3b0' },
  { key: 'progress', title: '🔨 En cours', chip: '#4cc9f0', note: '#cfeefd' },
  { key: 'qa', title: '🔍 En QA', chip: '#ff9f68', note: '#ffe3cf' },
  { key: 'ready', title: '✅ Prêt à merger', chip: '#80ed99', note: '#d8f9df' },
  { key: 'merged', title: '🎉 Mergé', chip: '#c77dff', note: '#eadcff' },
] as const;
type ColKey = (typeof COLS)[number]['key'];
interface Card {
  ref: string;
  title: string;
  who: string | null;
}

/** Sort a floor's real issues and PRs into Cubefarm's five columns. */
export function boardColumns(floor: MadinatFloor, agents: MadinatAgent[]): Record<ColKey, Card[]> {
  const cols: Record<ColKey, Card[]> = { backlog: [], progress: [], qa: [], ready: [], merged: [] };
  const onIssue = new Map(agents.filter((a) => a.issueNumber != null).map((a) => [a.issueNumber!, a.name]));
  const onPr = new Map(agents.filter((a) => a.prNumber != null).map((a) => [a.prNumber!, a.name]));
  const covered = new Set(floor.pulls.filter((p) => p.state !== 'CLOSED').flatMap((p) => p.closesIssues));
  for (const i of floor.issues) {
    if (covered.has(i.number)) continue;
    const who = onIssue.get(i.number) ?? null;
    (who ? cols.progress : cols.backlog).push({ ref: `#${i.number}`, title: i.title, who });
  }
  for (const p of floor.pulls) {
    const card = { ref: `PR #${p.number}`, title: p.title, who: onPr.get(p.number) ?? null };
    if (p.state === 'MERGED') cols.merged.push(card);
    else if (p.state === 'OPEN') (p.qa?.status === 'passed' && p.checks !== 'failing' ? cols.ready : p.qa ? cols.qa : cols.progress).push(card);
  }
  return cols;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth) cur = next;
    else {
      if (cur) out.push(cur);
      cur = w;
      if (out.length === maxLines) break;
    }
  }
  if (out.length < maxLines && cur) out.push(cur);
  return out.slice(0, maxLines);
}

/** The whiteboard: the floor's repo, then five columns of sticky notes, each with the agent on it. */
export function drawBoard(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, accent: string, cols: Record<ColKey, Card[]> | null) {
  ctx.fillStyle = '#f7f7f2';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 10);
  ctx.fillStyle = '#2b2d42';
  ctx.font = `700 30px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 28, 44, w - 56);
  if (!cols) {
    ctx.fillStyle = '#6c6f93';
    ctx.font = `22px ${SANS}`;
    ctx.fillText('Aucun bureau d’agents branché : le tableau montrera les vraies issues et PR de l’étage.', 28, h / 2, w - 56);
    return;
  }
  const colW = (w - 40) / COLS.length;
  COLS.forEach((c, ci) => {
    const x0 = 20 + ci * colW;
    const list = cols[c.key];
    ctx.fillStyle = c.chip;
    ctx.beginPath();
    ctx.roundRect(x0 + 6, 74, colW - 12, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#2b2d42';
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(`${c.title} · ${list.length}`, x0 + 16, 92, colW - 28);
    const noteH = 88;
    const fit = Math.max(0, Math.floor((h - 124) / (noteH + 10)));
    list.slice(0, list.length > fit ? fit - 1 : fit).forEach((card, i) => {
      const y = 120 + i * (noteH + 10);
      ctx.fillStyle = c.note;
      ctx.fillRect(x0 + 8, y, colW - 16, noteH);
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(x0 + 8, y + noteH - 4, colW - 16, 4);
      ctx.fillStyle = '#2b2d42';
      ctx.font = `700 15px ${MONO}`;
      ctx.fillText(card.ref, x0 + 16, y + 16);
      ctx.font = `15px ${SANS}`;
      wrap(ctx, card.title, colW - 36, 2).forEach((line, k) => ctx.fillText(line, x0 + 16, y + 40 + k * 18));
      if (card.who) {
        ctx.fillStyle = '#5a5f7a';
        ctx.font = `600 13px ${SANS}`;
        ctx.fillText(`👤 ${card.who}`, x0 + 16, y + noteH - 14, colW - 36);
      }
    });
    if (list.length > fit && fit > 0) {
      ctx.fillStyle = '#6c6f93';
      ctx.font = `600 16px ${SANS}`;
      ctx.fillText(`+ ${list.length - fit + 1} de plus`, x0 + 16, 120 + (fit - 1) * (noteH + 10) + 30);
    }
  });
}
