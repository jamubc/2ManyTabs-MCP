import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDataDir } from './snapshots.js';

// A shared secret proves both ends of a bridge connection: hosts read it from an owner-only
// file, the extension gets it once when the user pastes the pairing code into its popup.
// Neither side sends the secret itself, only HMACs over the other side's random nonce.

export function pairingCodeFile(env = process.env) {
  return env.MANYTABS_PAIRING_FILE || path.join(appDataDir(env), 'pairing-code');
}

export function loadPairingCode(file = pairingCodeFile()) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(file, crypto.randomBytes(24).toString('base64url'), { flag: 'wx', mode: 0o600 });
  } catch (err) {
    if (err.code !== 'EEXIST') throw err; // another host created it first
  }
  return fs.readFileSync(file, 'utf8').trim();
}

export const newNonce = () => crypto.randomBytes(16).toString('hex');

// role is who is proving: 'client' (extension or follower) or 'host'.
export function proof(code, role, nonce) {
  return crypto.createHmac('sha256', code).update(`${role}:${nonce}`).digest('hex');
}

export function proofMatches(code, role, nonce, given) {
  if (typeof given !== 'string') return false;
  const want = Buffer.from(proof(code, role, nonce));
  const got = Buffer.from(given);
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// Client side of the handshake, for followers and tests. Resolves once the host has proved
// itself; rejects if it can't. Messages after that are passed to onMessage.
export function authenticate(socket, code, onMessage = () => {}) {
  return new Promise((resolve, reject) => {
    const myNonce = newNonce();
    let authed = false;
    socket.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (authed) return onMessage(msg);
      if (msg.type === 'challenge') {
        socket.send(JSON.stringify({ type: 'auth', nonce: myNonce, proof: proof(code, 'client', msg.nonce) }));
      } else if (msg.type === 'welcome') {
        if (!proofMatches(code, 'host', myNonce, msg.proof)) {
          socket.close(4002, 'Host failed to prove the pairing code');
          return reject(new Error('host failed to prove the pairing code'));
        }
        authed = true;
        resolve();
      }
    });
    socket.on('close', (codeNum, reason) => {
      if (!authed) reject(new Error(`closed before auth: ${codeNum} ${reason}`));
    });
  });
}
