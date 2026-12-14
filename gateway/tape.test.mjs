import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { canonical, nextReceipt, Tape, verifyChain } from './tape.mjs';

test('canonical JSON ignores key order', () => {
  assert.equal(canonical({ b: 1, a: [2, { d: 3, c: 4 }] }), canonical({ a: [2, { c: 4, d: 3 }], b: 1 }));
});

test('a chain verifies, and an edited receipt breaks it at its seq', () => {
  const a = nextReceipt(null, { action: 'merge' }, 1);
  const b = nextReceipt(a, { action: 'assign' }, 2);
  const c = nextReceipt(b, { action: 'hire' }, 3);
  assert.equal(verifyChain([a, b, c]).ok, true);
  assert.equal(verifyChain([a, { ...b, action: 'stop' }, c]).brokenAt, 2);
  assert.equal(verifyChain([a, c]).brokenAt, 3);
});

test('Tape persists, dedupes idempotency keys and re-verifies from disk', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tape-'));
  const file = path.join(dir, 't.jsonl');
  const t = new Tape(file);
  t.append({ action: 'merge', idem: 'k1' });
  t.append({ action: 'assign' });
  assert.equal(new Tape(file).seen('k1'), true);
  assert.equal(t.verify().ok, true);
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  lines[0] = lines[0].replace('"merge"', '"close-pr"');
  fs.writeFileSync(file, lines.join('\n'));
  assert.deepEqual(t.verify().brokenAt, 1);
});
