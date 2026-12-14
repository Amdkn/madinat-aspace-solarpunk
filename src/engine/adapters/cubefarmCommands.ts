// Write commands to a Cubefarm office (ADR-008). Only through the same-origin relay (/cubefarm), only for items
// read from Cubefarm, and only after a second confirming click in the UI. Every outcome goes to the R10 journal
// with what the server answered: a success is shown only when Cubefarm said ok.

export interface CfTarget {
  repo: string;
  number: number;
  kind: 'issue' | 'pull';
}

/** Parse a city item id produced by toCity(): "cf:owner/repo#12" (issue) or "cf:owner/repo!34" (pull). */
export function parseCfId(id: string): CfTarget | null {
  const m = /^cf:([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+)([#!])(\d+)$/.exec(id);
  return m ? { repo: m[1], number: Number(m[3]), kind: m[2] === '!' ? 'pull' : 'issue' } : null;
}

async function post(base: string, path: string, body: unknown, fetcher: typeof fetch): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetcher(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
    const text = (await res.text()).slice(0, 200);
    let ok = res.ok;
    try {
      const j = JSON.parse(text) as { ok?: boolean; error?: string };
      if (j.ok === false || j.error) ok = false;
    } catch {
      /* non-JSON body: trust the status code */
    }
    return { ok, detail: `${res.status} ${text}` };
  } catch (e) {
    return { ok: false, detail: (e as Error).message };
  }
}

export function mergePull(base: string, t: CfTarget, fetcher: typeof fetch = fetch) {
  return post(base, `/api/repos/${encodeURIComponent(t.repo)}/pulls/${t.number}/merge`, { method: 'squash' }, fetcher);
}

export function sendToQa(base: string, t: CfTarget, fetcher: typeof fetch = fetch) {
  return post(base, `/api/repos/${encodeURIComponent(t.repo)}/pulls/${t.number}/qa`, {}, fetcher);
}

export function messageCeo(base: string, text: string, fetcher: typeof fetch = fetch) {
  return post(base, '/api/ceo/message', { text: text.slice(0, 2000) }, fetcher);
}

/** Approve or reject a hire / let-go request waiting in Cubefarm's lobby. */
export function decideRequest(base: string, id: string, approve: boolean, fetcher: typeof fetch = fetch) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return Promise.resolve({ ok: false, detail: 'identifiant de demande invalide' });
  return post(base, `/api/requests/${id}/${approve ? 'approve' : 'reject'}`, {}, fetcher);
}

/** Hire one more agent on a floor (repository). Cubefarm picks the default CLI and model. */
export function hireAgent(base: string, repo: string, name: string, fetcher: typeof fetch = fetch) {
  return post(base, `/api/repos/${encodeURIComponent(repo)}/agents`, { name: name.slice(0, 40) }, fetcher);
}
