// aspace.tape: the append-only, hash-chained log of R10 receipts (F-60). One JSON line per receipt; each carries the
// hash of the previous one, so a removed or edited line breaks the chain and `verify` says where.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const GENESIS = '0'.repeat(64);

/** Canonical JSON (sorted keys), so the same receipt always hashes the same. */
export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v)
    .sort()
    .filter((k) => v[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
    .join(',')}}`;
}

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

/** The receipt's hash covers every field but `hash` itself. */
export function hashReceipt(r) {
  const { hash: _h, ...rest } = r;
  return sha256(canonical(rest));
}

/** Pure: the next receipt after `prev` (or the genesis). */
export function nextReceipt(prev, fields, at = Date.now()) {
  const r = {
    r10: 1,
    seq: prev ? prev.seq + 1 : 1,
    at: new Date(at).toISOString(),
    actor: fields.actor ?? 'founder',
    action: fields.action,
    target: fields.target ?? null,
    source: fields.source ?? 'madinat',
    request: fields.request ?? null,
    result: fields.result ?? null,
    proof: fields.proof ?? null,
    idem: fields.idem ?? null,
    prev: prev ? prev.hash : GENESIS,
  };
  r.hash = hashReceipt(r);
  return r;
}

/** Pure: checks a whole chain; returns the first broken seq, or null when it holds. */
export function verifyChain(receipts) {
  let prev = null;
  for (const r of receipts) {
    if (r.prev !== (prev ? prev.hash : GENESIS) || r.seq !== (prev ? prev.seq + 1 : 1) || r.hash !== hashReceipt(r)) {
      return { ok: false, brokenAt: r.seq, count: receipts.length };
    }
    prev = r;
  }
  return { ok: true, brokenAt: null, count: receipts.length, head: prev ? prev.hash : GENESIS };
}

export class Tape {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.receipts = fs.existsSync(file)
      ? fs
          .readFileSync(file, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      : [];
    this.idems = new Set(this.receipts.map((r) => r.idem).filter(Boolean));
  }

  get last() {
    return this.receipts[this.receipts.length - 1] ?? null;
  }

  /** Whether an idempotency key was already receipted (replay without duplicates). */
  seen(idem) {
    return !!idem && this.idems.has(idem);
  }

  append(fields) {
    const r = nextReceipt(this.last, fields);
    fs.appendFileSync(this.file, `${JSON.stringify(r)}\n`);
    this.receipts.push(r);
    if (r.idem) this.idems.add(r.idem);
    return r;
  }

  /** Re-reads the file from disk and checks it (catches edits made behind the gateway's back). */
  verify() {
    const onDisk = fs.existsSync(this.file)
      ? fs
          .readFileSync(this.file, 'utf8')
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      : [];
    return verifyChain(onDisk);
  }
}
