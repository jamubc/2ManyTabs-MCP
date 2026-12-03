import fs from 'node:fs';
import http from 'node:http';
import { startBridge, callExtension, isExtensionConnected, bridgeStatus } from '../bridge.js';
import { WebSocket } from 'ws';
import { usePairingFile, connectPaired, closeCode } from './pairing.js';
import { proof, newNonce, PROTOCOL, OTHER_PROTOCOL } from '../lib/auth.js';

const PORT = Number(process.env.MANYTABS_BRIDGE_PORT) || 9876;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const assert = (cond, msg) => { console.error(cond ? '  ✓' : '  ✗', msg); if (!cond) failures++; };

const code = usePairingFile();
startBridge();
await sleep(300);
assert(bridgeStatus().role === 'owner', 'lone host became OWNER (bound the port)');

const origin = 'chrome-extension://mock-extension-id-for-testing';

let rejected;
try { await connectPaired(`ws://127.0.0.1:${PORT}/`, { origin }, 'wrong-code'); } catch (e) { rejected = e; }
assert(/4001/.test(rejected?.message), 'extension with the wrong pairing code is closed with 4001');
assert(!isExtensionConnected(), 'a rejected extension is never registered');

const silent = new WebSocket(`ws://127.0.0.1:${PORT}/`, { origin });
silent.on('open', () => silent.send(JSON.stringify({ id: 1, result: 'spoofed' })));
assert(await closeCode(silent) === 4001, 'a message other than auth before pairing is rejected');

const ext = await connectPaired(`ws://127.0.0.1:${PORT}/`, { origin }, code, (msg) => {
  if (msg.type) return;
  ext.send(JSON.stringify({ id: msg.id, result: { pong: true, echoAction: msg.action } }));
});
await sleep(100);
assert(isExtensionConnected(), 'isExtensionConnected() true once a paired extension joins');

const local = await callExtension('ping');
assert(local?.pong === true, 'OWNER local call resolves via the extension');
assert(local?.echoAction === 'ping', 'OWNER forwarded the correct action to the extension');

const intruder = new WebSocket(`ws://127.0.0.1:${PORT}/peer`);
const intruderReplies = [];
intruder.on('message', (raw) => intruderReplies.push(JSON.parse(raw)));
intruder.on('open', () => intruder.send(JSON.stringify({ type: 'call', peerReqId: 1, action: 'query_tabs', params: {} })));
assert(await closeCode(intruder) === 4001, 'an unpaired follower is closed with 4001');
assert(intruderReplies.every((m) => m.type === 'challenge'), 'an unpaired follower gets nothing but the challenge');

let onReply = () => {};
const peer = await connectPaired(`ws://127.0.0.1:${PORT}/peer`, {}, code, (msg) => onReply(msg));
const reply = await new Promise((resolve) => {
  onReply = resolve;
  peer.send(JSON.stringify({ type: 'call', peerReqId: 42, action: 'query_tabs', params: {} }));
});
assert(reply.type === 'reply', 'OWNER answers a paired follower with type=reply');
assert(reply.peerReqId === 42, 'OWNER preserves peerReqId for correlation');
assert(reply.result?.echoAction === 'query_tabs', 'OWNER routed the follower call to the extension and back');

ext.close();
await sleep(150);
let emsg = '';
try { await callExtension('ping'); } catch (e) { emsg = e.message; }
assert(/not connected/i.test(emsg), 'call rejects with the clear "not connected" message when the extension is gone');

async function extensionSpeaking(protocol) {
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/`, { origin });
  socket.on('message', (raw) => {
    const msg = JSON.parse(raw);
    if (msg.type === 'challenge') socket.send(JSON.stringify({ type: 'auth', nonce: newNonce(), proof: proof(code, 'client', msg.nonce), protocol }));
  });
  const closed = await closeCode(socket);
  let message = '';
  try { await callExtension('ping'); } catch (e) { message = e.message; }
  return { closed, message };
}

const newer = await extensionSpeaking(PROTOCOL + 1);
assert(newer.closed === OTHER_PROTOCOL, `a paired extension on another protocol is closed with ${OTHER_PROTOCOL}`);
assert(/newer than this host/.test(newer.message), 'calls then say the extension is newer and the host needs updating');
assert(!isExtensionConnected(), 'an extension on another protocol is never registered');

const older = await extensionSpeaking(undefined);
assert(/older than this host/.test(older.message), 'an extension that names no protocol is reported as older');

const back = await connectPaired(`ws://127.0.0.1:${PORT}/`, { origin }, code, () => {});
back.close();
await sleep(150);
let after = '';
try { await callExtension('ping'); } catch (e) { after = e.message; }
assert(/not connected/i.test(after), 'a matching extension clears the protocol message');

const httpProbe = await new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port: PORT, method: 'OPTIONS', path: '/' }, (res) => {
    res.resume();
    resolve({ status: res.statusCode, headers: res.headers });
  });
  req.on('error', reject);
  req.end();
});
assert(httpProbe.status === 426, 'HTTP requests return 426 Upgrade Required');
assert(!httpProbe.headers['access-control-allow-origin'] && !httpProbe.headers['access-control-allow-private-network'],
  'HTTP responses expose no CORS or Private Network Access headers');

fs.rmSync(process.env.MANYTABS_PAIRING_FILE);
const { loadPairingCode } = await import('../lib/auth.js');
const rotatedCode = loadPairingCode();
assert(rotatedCode !== code, 'deleting pairing-code creates a fresh secret');
const rotatedExt = await connectPaired(`ws://127.0.0.1:${PORT}/`, { origin }, rotatedCode, () => {});
assert(isExtensionConnected(), 'extension pairs immediately after pairing-code rotation without host restart');
rotatedExt.close();

console.error(failures === 0 ? '\nOWNER PATH: ALL PASS' : `\nOWNER PATH: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
