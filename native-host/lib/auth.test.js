import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { loadPairingCode, pairingCodeFile, newNonce, proof, proofMatches } from './auth.js';

globalThis.crypto ??= webcrypto; // Node 18
const extension = await import('../../extension/lib/pairing.js');

const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), '2manytabs-auth-')), 'sub', 'pairing-code');

describe('loadPairingCode', () => {
  it('creates an owner-only code once and returns the same code after', () => {
    const file = tempFile();
    const code = loadPairingCode(file);
    assert.match(code, /^[A-Za-z0-9_-]{32}$/);
    assert.equal(loadPairingCode(file), code);
    if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  });

  it('honours MANYTABS_PAIRING_FILE', () => {
    assert.equal(pairingCodeFile({ MANYTABS_PAIRING_FILE: '/x/code' }), '/x/code');
  });
});

describe('proof', () => {
  it('matches only the same code, role and nonce', () => {
    const nonce = newNonce();
    const p = proof('code', 'client', nonce);
    assert.ok(proofMatches('code', 'client', nonce, p));
    assert.ok(!proofMatches('other', 'client', nonce, p));
    assert.ok(!proofMatches('code', 'host', nonce, p), 'a client proof cannot be replayed as the host');
    assert.ok(!proofMatches('code', 'client', newNonce(), p));
    assert.ok(!proofMatches('code', 'client', nonce, undefined));
    assert.ok(!proofMatches('code', 'client', nonce, p.slice(1)));
  });

  it('agrees with the extension implementation', async () => {
    const nonce = extension.newNonce();
    assert.match(nonce, /^[0-9a-f]{32}$/);
    assert.equal(await extension.proof('s3cret', 'host', nonce), proof('s3cret', 'host', nonce));
    assert.ok(proofMatches('s3cret', 'client', nonce, await extension.proof('s3cret', 'client', nonce)));
  });
});
