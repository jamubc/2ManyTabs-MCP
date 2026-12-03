// Extension side of the bridge handshake; must match native-host/lib/auth.js.
export const BAD_PAIRING = 4001; // the host rejected our proof
export const BAD_HOST = 4002; // the host failed to prove itself
export const OTHER_PROTOCOL = 4004;
export const PROTOCOL = 1;

const encoder = new TextEncoder();

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function newNonce() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

export async function proof(code, role, nonce) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${role}:${nonce}`)));
}

function sameHex(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Feed it every message until `authed`; each step says what to do: { send }, { authed }, or { reject }.
// The host's expected proof is computed up front so 'welcome' sets `authed` synchronously, before
// any message that follows it can be read as unauthenticated.
export async function startHandshake(code) {
  const nonce = newNonce();
  const hostProof = await proof(code, 'host', nonce);
  let authed = false;
  let challenged = false;
  let hostProtocol = 0;
  return {
    get authed() { return authed; },
    get hostProtocol() { return hostProtocol; },
    async receive(msg) {
      if (challenged && !authed && msg.type === 'welcome' && sameHex(msg.proof, hostProof)) {
        authed = true;
        return { authed: true };
      }
      if (!challenged && !authed && msg.type === 'challenge' && typeof msg.nonce === 'string' && msg.nonce.length >= 16 && msg.nonce.length <= 128) {
        challenged = true;
        hostProtocol = msg.protocol ?? 0;
        return { send: { type: 'auth', nonce, proof: await proof(code, 'client', msg.nonce), protocol: PROTOCOL } };
      }
      return { reject: BAD_HOST };
    },
  };
}
