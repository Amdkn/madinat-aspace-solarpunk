import test from 'node:test';
import assert from 'node:assert/strict';
import { parseV6Projection, projectionEndpoint, readV6Projection } from './v6Workgraph.mjs';
const end = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/v6-workgraph-public';
const fixture = (now = Date.now()) => ({
  schema: 'aspace.v6.workgraph-public.v1', observed_at: new Date(now).toISOString(), total: 12,
  counts: { capture: 0, ready: 0, running: 0, review: 0, done: 0, blocked: 0 },
  missions: [
    ...Array.from({ length: 10 }, (_, i) => ({ mission_id: 'V6-W' + String(i + 1).padStart(2, '0') + '-M01', title: 'titre public ' + i, state: 'done', updated_at: new Date(now).toISOString(), private_value: 'excluded' })),
    { mission_id: 'V6-W10-M02', title: 't', state: 'review', updated_at: new Date(now).toISOString() },
    { mission_id: 'V6-W09-M99', title: 't', state: 'ready', updated_at: new Date(now).toISOString() },
  ],
});
test('reads the public projection without any credential and keeps only counters', async () => {
  const v = await readV6Projection(end, async (url, options) => {
    assert.equal(url, end); assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, undefined);
    return Response.json(fixture());
  });
  assert.equal(v.source, 'supabase-v6');
  assert.equal(v.fronts.length, 10);
  assert.deepEqual(v.fronts[9].counts, { capture: 0, ready: 0, running: 0, review: 1, done: 1, blocked: 0 });
  assert.equal(v.fronts[8].counts.ready, 1);
  assert.ok(!JSON.stringify(v).includes('private_'));
  assert.ok(!JSON.stringify(v).includes('titre public'));
});
test('does not accept a duplicate mission, an unknown front, a wrong schema or stale data', () => {
  const v = fixture(); v.missions[1].mission_id = v.missions[0].mission_id;
  assert.throws(() => parseV6Projection(v), /duplicate/);
  const w = fixture(); w.missions[0].mission_id = 'V6-W11-M01';
  assert.throws(() => parseV6Projection(w), /unknown/);
  const x = fixture(); x.missions[0].state = 'simulated';
  assert.throws(() => parseV6Projection(x), /invalid state/);
  assert.throws(() => parseV6Projection({ ...fixture(), schema: 'aspace.v6.workgraph-projection.v1' }), /invalid/);
  assert.throws(() => parseV6Projection(fixture(Date.now() - 90000)), /stale/);
});
test('confines the endpoint to the public function and refuses redirects', () => {
  assert.equal(projectionEndpoint(end), end);
  for (const change of [end.replace('https:', 'http:'), end.replace('supabase.co','supabase.co.evil.invalid'), end+'?next=other', end.replace('https://','https://name@'), end.replace('v6-workgraph-public','v6-workgraph-projection'), 'https://127.0.0.1/functions/v1/v6-workgraph-public']) assert.throws(() => projectionEndpoint(change));
});
test('refuses oversized, failed and non-JSON upstream responses', async () => {
  await assert.rejects(readV6Projection(end, async () => Response.json('x'.repeat(270000))), /too large/);
  await assert.rejects(readV6Projection(end, async () => new Response('down', {status:503})), /unavailable/);
  await assert.rejects(readV6Projection(end, async () => new Response('unexpected HTML')), /unavailable/);
});

test('the Vercel relay fails closed on production, custom hosts and missing config', async () => {
  const { default: handler } = await import('../api/v6/workgraph.js');
  const original = Object.fromEntries(['VERCEL_ENV','VERCEL_URL','V6_WORKGRAPH_URL'].map(k => [k,process.env[k]]));
  const initialFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {calls++; return Response.json(fixture());};
  const request = async (method, host) => {
    let code;
    const res = { setHeader(){}, status(c){code=c;return this;}, json(body){return body;} };
    const payload = await handler({ method, headers:{host} },res);
    return { code,payload };
  };
  try {
    delete process.env.V6_WORKGRAPH_URL;
    const host = 'fixture-amd-lab.vercel.app';
    process.env.VERCEL_URL = host;
    process.env.VERCEL_ENV = 'production';
    assert.equal((await request('GET',host)).code,404);
    process.env.VERCEL_ENV = 'preview';
    assert.equal((await request('GET','custom.example')).code,404);
    assert.equal((await request('POST',host)).code,405);
    assert.equal((await request('GET',host)).code,503);
    assert.equal(calls,0);
    process.env.V6_WORKGRAPH_URL = end;
    const checked = await request('GET',host);
    assert.equal(checked.code,200);
    assert.equal(checked.payload.fronts.length,10);
    assert.equal(calls,1);
  } finally {
    globalThis.fetch = initialFetch;
    for (const [k,val] of Object.entries(original)) { if (val===undefined) delete process.env[k]; else process.env[k]=val; }
  }
});
