const STATES = ['capture', 'ready', 'running', 'review', 'done', 'blocked'];
const IDS = Array.from({ length: 10 }, (_, i) => 'V6-W' + String(i + 1).padStart(2, '0'));
const MAX_BYTES = 16384;
const MAX_AGE = 60000;

export function projectionEndpoint(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname) ||
      url.username || url.password || url.port || url.search || url.hash ||
      url.pathname !== '/functions/v1/v6-workgraph-projection') throw new Error('invalid V6 projection endpoint');
  return url.href;
}

export function parseV6Projection(input, now = Date.now()) {
  if (!input || input.schema !== 'aspace.v6.workgraph-projection.v1' || input.source !== 'supabase-v6' ||
      typeof input.observed_at !== 'string' || !Array.isArray(input.fronts) || input.fronts.length !== IDS.length) throw new Error('invalid projection');
  const observed = Date.parse(input.observed_at);
  if (!Number.isFinite(observed) || observed > now + 3000 || now - observed > MAX_AGE) throw new Error('stale or future projection');
  const byId = new Map();
  for (const f of input.fronts) {
    if (!f || !IDS.includes(f.id) || byId.has(f.id) || !f.counts) throw new Error('unknown or duplicate front');
    const counts = {};
    for (const state of STATES) {
      const n = f.counts[state];
      if (!Number.isSafeInteger(n) || n < 0 || n > 1000000) throw new Error('invalid counter');
      counts[state] = n;
    }
    byId.set(f.id, { id: f.id, counts });
  }
  // Copy only the projection fields, never upstream payloads or secrets.
  return { schema: input.schema, source: input.source, observed_at: new Date(observed).toISOString(), fronts: IDS.map(id => byId.get(id)) };
}

export async function readV6Projection(endpoint, token, fetcher = fetch) {
  if (typeof token !== 'string' || !token || /\s/.test(token)) throw new Error('missing V6 credentials');
  const response = await fetcher(projectionEndpoint(endpoint), {
    method: 'GET', redirect: 'error', cache: 'no-store',
    headers: { accept: 'application/json', authorization: 'Bearer ' + token },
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
