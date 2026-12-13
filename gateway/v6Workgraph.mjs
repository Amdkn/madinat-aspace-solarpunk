const STATES = ['capture', 'ready', 'running', 'review', 'done', 'blocked'];
const IDS = Array.from({ length: 10 }, (_, i) => 'V6-W' + String(i + 1).padStart(2, '0'));
const MAX_BYTES = 262144;
const MAX_AGE = 60000;

export function projectionEndpoint(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) ||
      url.username || url.password || url.port || url.search || url.hash ||
      url.pathname !== '/functions/v1/v6-workgraph-public') throw new Error('invalid V6 projection endpoint');
  return url.href;
}

// ADR 0004 (V6) : la projection publique sert une ligne par mission, sans jeton.
// On n'en garde que les compteurs par front ; aucun titre ni autre champ n'est recopié.
export function parseV6Projection(input, now = Date.now()) {
  if (!input || input.schema !== 'aspace.v6.workgraph-public.v1' ||
      typeof input.observed_at !== 'string' || !Array.isArray(input.missions) || input.missions.length > 1000) throw new Error('invalid projection');
  const observed = Date.parse(input.observed_at);
  if (!Number.isFinite(observed) || observed > now + 3000 || now - observed > MAX_AGE) throw new Error('stale or future projection');
  const byId = new Map(IDS.map(id => [id, Object.fromEntries(STATES.map(s => [s, 0]))]));
  const seen = new Set();
  for (const m of input.missions) {
    const id = m && typeof m.mission_id === 'string' ? m.mission_id : '';
    if (!/^V6-W(0[1-9]|10)-M[0-9]{2}$/.test(id) || seen.has(id)) throw new Error('unknown or duplicate mission');
    if (!STATES.includes(m.state)) throw new Error('invalid state');
    seen.add(id);
    byId.get(id.slice(0, 6))[m.state] += 1;
  }
  return { schema: 'aspace.v6.workgraph-projection.v1', source: 'supabase-v6', observed_at: new Date(observed).toISOString(),
    fronts: IDS.map(id => ({ id, counts: byId.get(id) })) };
}

export async function readV6Projection(endpoint, fetcher = fetch) {
  const response = await fetcher(projectionEndpoint(endpoint), {
    method: 'GET', redirect: 'error', cache: 'no-store',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('application/json') || !response.body) throw new Error('V6 projection unavailable');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > MAX_BYTES) throw new Error('projection too large');
      text += decoder.decode(next.value, { stream: true });
    }
    text += decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
  return parseV6Projection(JSON.parse(text));
}
