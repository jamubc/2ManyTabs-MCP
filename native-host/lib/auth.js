import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDataDir } from './paths.js';

// A shared secret proves both ends of a bridge connection: hosts read it from an owner-only
// file, the extension gets it once when the user pastes the pairing code into its popup.
// Neither side sends the secret itself, only HMACs over the other side's random nonce.
// The extension's side is extension/lib/pairing.js; keep the two in step.

export const BAD_PAIRING = 4001; // the client's proof was wrong or missing
export const BAD_HOST = 4002; // the host's proof was wrong
export const OTHER_PROTOCOL = 4004;
export const PROTOCOL = 1;
const AUTH_TIMEOUT_MS = 5_000;

export function pairingCodeFile(env = process.env) {
  return env.MANYTABS_PAIRING_FILE || path.join(appDataDir(env), 'pairing-code');
}

export function loadPairingCode(file = pairingCodeFile()) {
  try {
    const existing = fs.readFileSync(file, 'utf8').trim();
    if (existing.length >= 16) return existing;
    fs.writeFileSync(file, crypto.randomBytes(24).toString('base64url'), { mode: 0o600 });
    fs.chmodSync(file, 0o600);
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

// Host side of the handshake. Calls onAuthed once the client has proved the code and the host
// has proved it back; anything else closes the socket.
export function challenge(socket, code, onAuthed, onOtherProtocol = () => {}) {
  const nonce = newNonce();
  const timer = setTimeout(() => socket.close(BAD_PAIRING, 'Pairing timed out'), AUTH_TIMEOUT_MS);
  socket.on('close', () => clearTimeout(timer));
  socket.once('message', (raw) => {
    clearTimeout(timer);
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');
    if (text.length > 4096) {
      socket.close(BAD_PAIRING, 'Auth payload too large');
      return;
    }
    let msg = {};
    try { msg = JSON.parse(text); } catch {}
    if (msg.type !== 'auth' || typeof msg.nonce !== 'string' || msg.nonce.length < 16 || msg.nonce.length > 128 || !proofMatches(code, 'client', nonce, msg.proof)) {
      socket.close(BAD_PAIRING, 'Wrong pairing code');
      return;
    }
    if (msg.protocol !== PROTOCOL) {
      onOtherProtocol(msg.protocol ?? 0);
      socket.close(OTHER_PROTOCOL, `Bridge protocol ${msg.protocol ?? 0}, host speaks ${PROTOCOL}`);
      return;
    }
    socket.send(JSON.stringify({ type: 'welcome', proof: proof(code, 'host', msg.nonce) }));
    onAuthed();
  });
  socket.send(JSON.stringify({ type: 'challenge', nonce, protocol: PROTOCOL }));
}

// Client side of the handshake, for followers and tests. Resolves once the host has proved
// itself; rejects if it can't. Messages after that are passed to onMessage.
export function authenticate(socket, code, onMessage = () => {}) {
  return new Promise((resolve, reject) => {
    const myNonce = newNonce();
    let authed = false;
    const timer = setTimeout(() => socket.close(BAD_HOST, 'Host did not prove the pairing code'), AUTH_TIMEOUT_MS);
    socket.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (authed) return onMessage(msg);
      if (msg.type === 'challenge') {
        socket.send(JSON.stringify({ type: 'auth', nonce: myNonce, proof: proof(code, 'client', msg.nonce), protocol: PROTOCOL }));
      } else if (msg.type === 'welcome') {
        if (!proofMatches(code, 'host', myNonce, msg.proof)) {
          socket.close(BAD_HOST, 'Host failed to prove the pairing code');
          return reject(new Error('host failed to prove the pairing code'));
        }
        authed = true;
        clearTimeout(timer);
        resolve();
      }
    });
    socket.on('close', (codeNum, reason) => {
      clearTimeout(timer);
      if (!authed) reject(new Error(`closed before auth: ${codeNum} ${reason}`));
    });
  });
}
