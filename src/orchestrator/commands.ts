// Commands to the orchestrator, through the gateway's /cf proxy (which receipts them on aspace.tape and applies Beth
// and Jerry). Every call carries an idempotency key, so a double click never does the work twice.
import { useWorldStore } from '../store/useWorldStore';
import { useOrchestrator } from './useOrchestrator';

export class CommandError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const idem = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function cf<T = unknown>(method: string, path: string, body?: unknown, opts: { quiet?: boolean } = {}): Promise<T> {
  if (useOrchestrator.getState().source === 'agentOffice') {
    // Agent Office takes prompts and new workers only; the Cubefarm-only actions say so instead of failing with 503.
    const msg = 'Agent Office ne propose pas cette action (Cubefarm seulement)';
    if (!opts.quiet) useWorldStore.getState().pushToast(`ⓘ ${msg}`);
    throw new CommandError(msg, 501);
  }
  const r = await fetch(`/cf${path}`, {
    method,
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-madinat-idem': idem() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!r.ok) {
    const msg = (json as { error?: string } | null)?.error ?? `${r.status} ${r.statusText}`;
    if (!opts.quiet) useWorldStore.getState().pushToast(r.status === 423 ? `⏸ ${msg}` : `✗ ${msg}`);
    throw new CommandError(msg, r.status);
  }
  return json as T;
}

const repo = (id: string) => encodeURIComponent(id);
const onAgentOffice = () => useOrchestrator.getState().source === 'agentOffice';

/** Agent Office's commands go through the gateway's mirror (POST /api/ao/command), receipted the same way. */
export async function ao(body: Record<string, unknown>): Promise<unknown> {
  const r = await fetch('/api/ao/command', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', 'x-madinat-idem': idem() },
    body: JSON.stringify(body),
  });
  const json = (await r.json().catch(() => null)) as { error?: string } | null;
  if (!r.ok) {
    const msg = json?.error ?? `${r.status}`;
    useWorldStore.getState().pushToast(r.status === 423 ? `⏸ ${msg}` : `✗ ${msg}`);
    throw new CommandError(msg, r.status);
  }
  return json;
}

/** Where an agent's terminal is served (Cubefarm's /ws/term, or the gateway's bridge to Agent Office). */
export const termPath = (agentId: string) =>
  onAgentOffice() ? `/ao-term?agent=${encodeURIComponent(agentId)}` : `/cf/ws/term?agent=${encodeURIComponent(agentId)}`;

export const commands = {
  assign: (agentId: string, issueNumber: number, note?: string) => cf('POST', `/api/agents/${agentId}/assign`, { issueNumber, note }),
  messageAgent: (agentId: string, text: string) =>
    onAgentOffice() ? ao({ t: 'prompt', workerId: agentId, prompt: text }) : cf('POST', `/api/agents/${agentId}/message`, { text }),
  stopAgent: (agentId: string) => cf('POST', `/api/agents/${agentId}/stop`),
  merge: (repoId: string, pr: number) => cf('POST', `/api/repos/${repo(repoId)}/pulls/${pr}/merge`, { method: 'squash' }),
  sendToQa: (repoId: string, pr: number) => cf('POST', `/api/repos/${repo(repoId)}/pulls/${pr}/qa`, {}),
  sendBack: (repoId: string, pr: number, note: string) => cf('POST', `/api/repos/${repo(repoId)}/pulls/${pr}/fix`, { note }),
  createIssue: (repoId: string, title: string, body: string, assignTo?: string) =>
    cf<{ number: number }>('POST', `/api/repos/${repo(repoId)}/issues`, { title, body, assignTo }),
  startPreview: (repoId: string, pr?: number) => cf('POST', `/api/repos/${repo(repoId)}/preview`, pr ? { pr } : {}),
  messageCeo: (text: string) => cf('POST', '/api/ceo/message', { text }),
  approveHire: (id: string) => cf('POST', `/api/requests/${id}/approve`, {}),
  rejectHire: (id: string, note = '') => cf('POST', `/api/requests/${id}/reject`, { note }),
  hire: (repoId: string, o: { name?: string; cli?: string; model?: string; effort?: string; host?: string; prompt?: string }) =>
    onAgentOffice()
      ? ao({ t: 'spawn', kind: o.cli === 'shell' ? 'shell' : 'agent', prompt: o.prompt, repoId })
      : cf('POST', `/api/repos/${repo(repoId)}/agents`, { name: o.name ?? '', cli: o.cli ?? '', model: o.model ?? '', effort: o.effort ?? '', host: o.host ?? '', look: '' }),
};

/** A preview's address through the gateway (Cubefarm's own /preview/<port>/ gateway, proxied same-origin). */
export const previewSrc = (port: number) => `/preview/${port}/`;
