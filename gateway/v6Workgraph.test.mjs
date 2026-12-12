import test from 'node:test';
import assert from 'node:assert/strict';
import { parseV6Projection, projectionEndpoint, readV6Projection } from './v6Workgraph.mjs';
const end = 'https://abcdefghijklmnopqrst.supabase.co/functions/v1/v6-workgraph-projection';
const fixture = (now = Date.now()) => ({
  schema: 'aspace.v6.workgraph-projection.v1', source: 'supabase-v6', observed_at: new Date(now).toISOString(),
  fronts: Array.from({ length: 10 }, (_, i) => ({
    id: 'V6-W' + String(i + 1).padStart(2, '0'),
    counts: { capture: i, ready: 0, running: 0, review: 0, done: 0, blocked: 0, private_value: 200 },
    private_name: 'excluded',
  })),
});
test('reports exactly ten genuine-source fronts and strips extra fields', async () => {
  const v = await readV6Projection(end, 'test-only', async (url, options) => {
    assert.equal(url, end); assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, 'Bearer test-only');
    return Response.json(fixture());
  });
  assert.equal(v.fronts.length, 10); assert.equal(v.fronts[9].counts.capture, 9);
  assert.ok(!JSON.stringify(v).includes('private_'));
});
test('does not accept a duplicate front, a simulated source or stale data', () => {
  const v = fixture(); v.fronts[1].id = v.fronts[0].id;
  assert.throws(() => parseV6Projection(v), /duplicate/);
  assert.throws(() => parseV6Projection({...fixture(), source: 'simulated'}), /invalid/);
  assert.throws(() => parseV6Projection(fixture(Date.now() - 90000)), /stale/);
});
test('confines the endpoint and refuses redirects before sending secrets', () => {
  assert.equal(projectionEndpoint(end), end);
  for (const change of [end.replace('https:', 'http:'), end.replace('supabase.co','supabase.co.evil.invalid'), end+'?next=other', end.replace('https://','https://name@'), 'https://127.0.0.1/functions/v1/v6-workgraph-projection']) assert.throws(() => projectionEndpoint(change));
});
test('refuses oversized, failed and non-JSON upstream responses', async () => {
  await assert.rejects(readV6Projection(end, 'test-only', async () => Response.json('x'.repeat(17000))), /too large/);
  await assert.rejects(readV6Projection(end, 'test-only', async () => new Response('down', {status:503})), /unavailable/);
  await assert.rejects(readV6Projection(end, 'test-only', async () => new Response('unexpected HTML')), /unavailable/);
});
