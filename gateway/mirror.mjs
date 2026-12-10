// The gateway's own view of Cubefarm: one websocket to its /ws, folded with Madinat's pure mapper, and the facts
// worth keeping (merges, PRs opened, QA verdicts, hires, cost) written to events.jsonl for the 12WY scorecard.
import fs from 'node:fs';
import WebSocket from 'ws';
import { applyCfEvent, emptyCfState, toSnapshot } from '../src/orchestrator/cubefarmMapper.ts';

/** Pure: what changed between two Cubefarm states that the scorecard counts. */
export function diffFacts(before, after, at = Date.now()) {
  const facts = [];
  for (const [id, repo] of after.repos) {
    const old = before.repos.get(id);
    const oldPulls = new Map((old?.pulls ?? []).map((p) => [p.number, p.state]));
    for (const p of repo.pulls ?? []) {
      const was = oldPulls.get(p.number);
      if (p.state === 'MERGED' && was !== 'MERGED' && old) facts.push({ at, kind: 'merge', repo: id, pr: p.number, title: p.title });
      if (p.state === 'OPEN' && was === undefined && old) facts.push({ at, kind: 'pr-opened', repo: id, pr: p.number, title: p.title });
    }
  }
  for (const [key, q] of after.qa) {
    const was = before.qa.get(key)?.status;
    if (q.status === was) continue;
    if (q.status === 'passed') facts.push({ at, kind: 'qa-passed', repo: q.repoId, pr: q.prNumber });
    if (q.status === 'failed') facts.push({ at, kind: 'qa-failed', repo: q.repoId, pr: q.prNumber });
    if (q.status === 'needs-human') facts.push({ at, kind: 'needs-human', repo: q.repoId, pr: q.prNumber });
  }
  if (before.agents.size > 0) {
    for (const [id, a] of after.agents) {
      const old = before.agents.get(id);
      if (!old) facts.push({ at, kind: 'hire', agent: a.name, repo: a.repoId });
      else if (a.costUsd > old.costUsd) facts.push({ at, kind: 'cost', agent: a.name, usd: a.costUsd - old.costUsd });
    }
  }
  return facts;
}

/** Pure: after a (re)connect snapshot, the merges of PRs we saw open but never saw merged (gateway down meanwhile). */
export function catchUpMerges(state, events, at = Date.now()) {
  const opened = new Set(events.filter((e) => e.kind === 'pr-opened').map((e) => `${e.repo}#${e.pr}`));
  const merged = new Set(events.filter((e) => e.kind === 'merge').map((e) => `${e.repo}#${e.pr}`));
  const facts = [];
  for (const [id, repo] of state.repos) {
    for (const p of repo.pulls ?? []) {
      const key = `${id}#${p.number}`;
      if (p.state === 'MERGED' && opened.has(key) && !merged.has(key)) facts.push({ at, kind: 'merge', repo: id, pr: p.number, title: p.title, caughtUp: true });
    }
  }
  return facts;
}

function cloneState(st) {
  return {
    demo: st.demo,
    repos: new Map([...st.repos].map(([k, v]) => [k, { ...v, pulls: [...(v.pulls ?? [])] }])),
    agents: new Map([...st.agents].map(([k, v]) => [k, { ...v }])),
    qa: new Map([...st.qa].map(([k, v]) => [k, { ...v }])),
    pendingHires: new Set(st.pendingHires),
    requests: new Map(st.requests),
    messages: st.messages,
  };
}

export class CubefarmMirror {
  constructor(wsUrl, eventsFile, log = console.log) {
    this.wsUrl = wsUrl;
    this.eventsFile = eventsFile;
    this.log = log;
    this.state = emptyCfState();
    this.live = false;
    this.events = fs.existsSync(eventsFile)
      ? fs
          .readFileSync(eventsFile, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      : [];
    this.listeners = new Set();
  }

  snapshot() {
    return toSnapshot(this.state);
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  start() {
    const open = () => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.on('open', () => this.log(`mirror: connected to ${this.wsUrl}`));
      ws.on('message', (buf) => {
        let ev;
        try {
          ev = JSON.parse(String(buf));
        } catch {
          return;
        }
        const before = cloneState(this.state);
        if (!applyCfEvent(this.state, ev)) return;
        let facts;
        if (ev.type === 'snapshot') {
          this.live = true;
          facts = before.repos.size ? diffFacts(before, this.state) : catchUpMerges(this.state, this.events);
        } else facts = diffFacts(before, this.state);
        for (const f of facts) {
          this.events.push(f);
          fs.appendFileSync(this.eventsFile, `${JSON.stringify(f)}\n`);
          this.onFact?.(f);
        }
        for (const fn of this.listeners) fn();
      });
      ws.on('close', () => {
        this.live = false;
        if (!this.stopped) setTimeout(open, 3000);
      });
      ws.on('error', () => {});
    };
    open();
  }

  stop() {
    this.stopped = true;
    this.ws?.close();
  }
}
