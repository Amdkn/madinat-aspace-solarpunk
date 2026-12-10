// Pure rules of the gateway: which Cubefarm commands dispatch new work, Beth's quiet hours (F-61), Jerry's
// kill-switches (F-62), and the 12 Week Year calendar (F-63). No I/O: tested in rules.test.mjs.

/** Commands that start new agent work. Beth and Jerry hold these; everything else (reads, stop, merge) goes through. */
const DISPATCH = [
  { method: 'POST', re: /^\/api\/agents\/[^/]+\/assign$/, action: 'assign' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/agents$/, action: 'hire' },
  { method: 'POST', re: /^\/api\/requests\/[^/]+\/approve$/, action: 'approve-hire' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/pulls\/\d+\/qa$/, action: 'send-to-qa' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/pulls\/\d+\/fix$/, action: 'send-back-to-dev' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/plan$/, action: 'plan-floor' },
  { method: 'POST', re: /^\/api\/ceo\/review$/, action: 'ceo-review' },
];

/** Every Cubefarm command Madinat receipts, with the R10 action name. */
const COMMANDS = [
  ...DISPATCH,
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/pulls\/\d+\/merge$/, action: 'merge' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/pulls\/\d+\/close$/, action: 'close-pr' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/issues$/, action: 'create-issue' },
  { method: 'POST', re: /^\/api\/repos\/[^/]+\/issues\/\d+\/close$/, action: 'close-issue' },
  { method: 'POST', re: /^\/api\/agents\/[^/]+\/message$/, action: 'message-agent' },
  { method: 'POST', re: /^\/api\/agents\/[^/]+\/stop$/, action: 'stop-agent' },
  { method: 'DELETE', re: /^\/api\/agents\/[^/]+$/, action: 'let-go' },
  { method: 'POST', re: /^\/api\/requests\/[^/]+\/reject$/, action: 'reject-hire' },
  { method: 'POST', re: /^\/api\/ceo\/message$/, action: 'message-ceo' },
  { method: 'PATCH', re: /^\/api\/repos\/[^/]+$/, action: 'update-floor' },
  { method: 'PATCH', re: /^\/api\/settings$/, action: 'update-settings' },
];

export function classifyCommand(method, pathname) {
  const c = COMMANDS.find((x) => x.method === method && x.re.test(pathname));
  if (!c) return null;
  return { action: c.action, dispatch: DISPATCH.includes(c), target: decodeURIComponent(pathname.split('/').slice(2).join('/')) };
}

/** Hour (0..23) and minute in a time zone, from a Date. */
export function localHour(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const h = Number(parts.find((p) => p.type === 'hour').value);
  const m = Number(parts.find((p) => p.type === 'minute').value);
  return h + m / 60;
}

/** Beth: no new dispatch between `from` and `to` o'clock (00h–05h by default), in the founder's time zone. */
export function isQuietHour(date, timeZone, [from, to] = [0, 5]) {
  const h = localHour(date, timeZone);
  return from <= to ? h >= from && h < to : h >= from || h < to;
}

/** Jerry's gauges (0..10, self-declared by the founder). Below the floor, a gauge holds new dispatch. */
export const JERRY_GAUGES = ['sante', 'social', 'joie', 'cash'];
export const JERRY_FLOOR = 3;

export function jerryHolds(harmony) {
  return JERRY_GAUGES.filter((g) => typeof harmony?.[g] === 'number' && harmony[g] < JERRY_FLOOR);
}

/** The canon 12WY cycle: S01 starts Monday 12 Oct 2026, S12 ends Sunday 3 Jan 2027. */
export const CYCLE_START = Date.UTC(2026, 9, 12);
const WEEK = 7 * 24 * 3600 * 1000;

/** 1..12 inside the cycle, 0 before it, 13+ after. */
export function cycleWeek(date) {
  const d = date.getTime() - CYCLE_START;
  return d < 0 ? 0 : Math.floor(d / WEEK) + 1;
}

export function weekBounds(week) {
  const start = CYCLE_START + (week - 1) * WEEK;
  return { start, end: start + WEEK };
}

/** Pure: a week's scorecard from the receipts and the mirrored orchestrator events. */
export function scorecard(week, receipts, events, plan) {
  const { start, end } = weekBounds(week);
  const inWeek = (t) => t >= start && t < end;
  const rec = receipts.filter((r) => inWeek(Date.parse(r.at)));
  const ev = events.filter((e) => inWeek(e.at));
  const count = (kind) => ev.filter((e) => e.kind === kind).length;
  const tactics = (plan?.tactics ?? []).filter((t) => t.week === week);
  const done = tactics.filter((t) => t.done).length;
  return {
    week,
    label: `S${String(week).padStart(2, '0')}`,
    from: new Date(start).toISOString().slice(0, 10),
    to: new Date(end - 1).toISOString().slice(0, 10),
    execution: tactics.length ? Math.round((done / tactics.length) * 100) : null,
    tactics: { planned: tactics.length, done },
    merges: count('merge'),
    prsOpened: count('pr-opened'),
    qaPassed: count('qa-passed'),
    qaFailed: count('qa-failed'),
    needsHuman: count('needs-human'),
    hires: count('hire'),
    costUsd: Math.round(ev.filter((e) => e.kind === 'cost').reduce((a, e) => a + (e.usd ?? 0), 0) * 100) / 100,
    receipts: rec.length,
    held: rec.filter((r) => r.result?.held).length,
  };
}
