// Extension side of the bridge handshake; must match native-host/lib/auth.js.
const encoder = new TextEncoder();

const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function newNonce() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

export async function proof(code, role, nonce) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(`${role}:${nonce}`)));
}
