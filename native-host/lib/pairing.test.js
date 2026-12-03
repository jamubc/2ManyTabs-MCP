// The extension's side of the handshake (extension/lib/pairing.js) against the host's (auth.js).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { newNonce, proof, proofMatches, PROTOCOL, OTHER_PROTOCOL } from './auth.js';

globalThis.crypto ??= webcrypto; // Node 18
const extension = await import('../../extension/lib/pairing.js');
const { startHandshake, BAD_HOST } = extension;

const challenge = (nonce, protocol = PROTOCOL) => ({ type: 'challenge', nonce, protocol });

describe('startHandshake', () => {
  it('answers a challenge with a proof the host accepts', async () => {
    const handshake = await startHandshake('code');
    const hostNonce = newNonce();
    const { send } = await handshake.receive(challenge(hostNonce));
    assert.equal(send.type, 'auth');
    assert.ok(proofMatches('code', 'client', hostNonce, send.proof));
    assert.equal(handshake.authed, false);
  });

  it('is authed by a welcome that proves the code, synchronously', async () => {
    const handshake = await startHandshake('code');
    const { send } = await handshake.receive(challenge(newNonce()));
    const step = handshake.receive({ type: 'welcome', proof: proof('code', 'host', send.nonce) });
    assert.equal(handshake.authed, true, 'set before the step resolves, so the next message is trusted');
    assert.deepEqual(await step, { authed: true });
  });

  it('rejects a welcome from a host that does not know the code', async () => {
    const handshake = await startHandshake('code');
    const { send } = await handshake.receive(challenge(newNonce()));
    assert.deepEqual(await handshake.receive({ type: 'welcome', proof: proof('other', 'host', send.nonce) }), { reject: BAD_HOST });
    assert.equal(handshake.authed, false);
  });

  it('rejects its own client proof echoed back as the welcome', async () => {
    const handshake = await startHandshake('code');
    const hostNonce = newNonce();
    const { send } = await handshake.receive(challenge(hostNonce));
    assert.deepEqual(await handshake.receive({ type: 'welcome', proof: send.proof }), { reject: BAD_HOST });
  });

  it('speaks the same protocol as the host and says so in its answer', async () => {
    assert.equal(extension.PROTOCOL, PROTOCOL);
    assert.equal(extension.OTHER_PROTOCOL, OTHER_PROTOCOL);
    const handshake = await startHandshake('code');
    const { send } = await handshake.receive(challenge(newNonce()));
    assert.equal(send.protocol, PROTOCOL);
    assert.equal(handshake.hostProtocol, PROTOCOL);
  });

  it('records the protocol of a host that names none as 0', async () => {
    const handshake = await startHandshake('code');
    await handshake.receive({ type: 'challenge', nonce: newNonce() });
    assert.equal(handshake.hostProtocol, 0);
  });

  it('rejects a command sent before pairing', async () => {
    const handshake = await startHandshake('code');
    assert.deepEqual(await handshake.receive({ id: 1, action: 'close_tabs', tab_ids: [1] }), { reject: BAD_HOST });
  });

  it('rejects a welcome before challenge and rejects a duplicate challenge', async () => {
    const h1 = await startHandshake('code');
    assert.deepEqual(await h1.receive({ type: 'welcome', proof: '0'.repeat(64) }), { reject: BAD_HOST });
    const h2 = await startHandshake('code');
    const first = await h2.receive(challenge(newNonce()));
    assert.ok(first.send);
    assert.deepEqual(await h2.receive(challenge(newNonce())), { reject: BAD_HOST });
  });
});
