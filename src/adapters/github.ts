// LIVE adapter (read-only). Maps real GitHub issues and pull requests onto the eight pavilions.
// Anti-corruption layer (DDD): GitHub's vocabulary stops here; the city only sees WorkItems with source 'live'.
// Public repositories need no token (60 requests/hour from the visitor's IP); nothing is ever written.

import { PAVILIONS, PAVILION_BY_ID, type PavilionId } from '../domain/ontology';
import type { WorkItem, WorkStatus } from '../domain/sim';

export interface GithubIssueLike {
  number: number;
  title: string;
  html_url: string;
  state: 'open' | 'closed';
  assignee?: unknown;
  assignees?: unknown[];
  labels?: ({ name?: string } | string)[];
  pull_request?: { merged_at?: string | null };
}

const KEYWORDS: Record<PavilionId, string[]> = {
  finance: ['finance', 'billing', 'invoice', 'stripe', 'payment', 'tresor', 'trésor'],
  hr: ['hr', 'talent', 'hire', 'onboard', 'recrut', 'people'],
  sales: ['sales', 'lead', 'crm', 'pipeline', 'icp'],
  marketing: ['marketing', 'growth', 'brand', 'seo', 'content', 'landing'],
  support: ['support', 'client', 'customer', 'ticket', 'cx'],
  operations: ['ops', 'infra', 'deploy', 'ci', 'docker', 'sop', 'workflow'],
  rd: ['feat', 'bug', 'code', 'refactor', 'ui', 'ux', '3d', 'world'],
  legal: ['legal', 'licence', 'license', 'soc2', 'compliance', 'privacy', 'contract'],
};

function labelNames(i: GithubIssueLike): string[] {
  return (i.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name ?? '')).map((x) => x.toLowerCase());
}

/** Explicit label `pavilion:<id>` wins; otherwise keyword match on labels then title; default is the Forge. */
export function pavilionFor(i: GithubIssueLike): PavilionId {
  const labels = labelNames(i);
  for (const l of labels) {
    const m = /^pavil(?:l)?ion:(\w+)$/.exec(l);
    if (m && m[1] in PAVILION_BY_ID) return m[1] as PavilionId;
  }
  const hay = `${labels.join(' ')} ${i.title.toLowerCase()}`;
  for (const p of PAVILIONS) if (KEYWORDS[p.id].some((k) => new RegExp(`\\b${k}`).test(hay))) return p.id;
  return 'rd';
}

export function statusFor(i: GithubIssueLike): WorkStatus {
  const assigned = Boolean(i.assignee) || (i.assignees?.length ?? 0) > 0;
  if (i.pull_request) {
    if (i.pull_request.merged_at) return 'merged';
    return i.state === 'open' ? 'review' : 'partial';
  }
  if (i.state === 'closed') return 'merged';
  if (labelNames(i).some((l) => l.includes('blocked'))) return 'blocked';
  return assigned ? 'in_progress' : 'backlog';
}

export function toWorkItems(repo: string, issues: GithubIssueLike[]): Omit<WorkItem, 'createdAt' | 'reviewFails' | 'progress'>[] {
  return issues.map((i) => {
    const pavilion = pavilionFor(i);
    return {
      id: `${repo}#${i.number}`,
      kind: PAVILION_BY_ID[pavilion].produces,
      title: `${i.pull_request ? 'PR' : 'Issue'} #${i.number} — ${i.title}`,
      pavilion,
      status: statusFor(i),
      assignee: null,
      source: 'live' as const,
      url: i.html_url,
    };
  });
}

/** Valid "owner/repo" strings only — the value comes from the URL and is placed in a request path. */
export function parseRepo(raw: string | null): string | null {
  if (!raw) return null;
  const v = raw.trim();
  return /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(v) ? v : null;
}

export async function fetchLive(repo: string, fetcher: typeof fetch = fetch): Promise<ReturnType<typeof toWorkItems>> {
  const res = await fetcher(`https://api.github.com/repos/${repo}/issues?state=all&per_page=60&sort=updated`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} pour ${repo}`);
  return toWorkItems(repo, (await res.json()) as GithubIssueLike[]);
}
