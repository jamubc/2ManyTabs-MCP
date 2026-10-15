import http from 'http';
import { WebSocketServer } from 'ws';
import { newNonce, proof, proofMatches } from '../lib/auth.js';
import { usePairingFile } from './pairing.js';

const PORT = Number(process.env.MANYTABS_BRIDGE_PORT) || 9876;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const assert = (cond, msg) => { console.error(cond ? '  ✓' : '  ✗', msg); if (!cond) failures++; };

const code = usePairingFile();

// A stand-in owner that runs the host side of the handshake.
const httpServer = http.createServer((req, res) => { res.writeHead(200); res.end('ok'); });
const wss = new WebSocketServer({ server: httpServer });
let sawPeer = false;
let peerProved = false;
wss.on('connection', (socket, req) => {
  if (req.url !== '/peer') return;
  sawPeer = true;
  const nonce = newNonce();
  socket.on('message', (raw) => {
    const msg = JSON.parse(raw);
    if (msg.type === 'auth') {
      peerProved = proofMatches(code, 'client', nonce, msg.proof);
      socket.send(JSON.stringify({ type: 'welcome', proof: proof(code, 'host', msg.nonce) }));
    } else if (msg.type === 'call' && peerProved) {
      socket.send(JSON.stringify({ type: 'reply', peerReqId: msg.peerReqId, result: { pong: true, echoAction: msg.action } }));
    }
  });
  socket.send(JSON.stringify({ type: 'challenge', nonce }));
});
await new Promise((r) => httpServer.listen(PORT, '127.0.0.1', r));

const { startBridge, callExtension, bridgeStatus } = await import('../bridge.js');
startBridge();
await sleep(400);
assert(bridgeStatus().role === 'follower', 'host became FOLLOWER (port already held)');
assert(sawPeer, 'FOLLOWER connected to the owner /peer endpoint');
assert(peerProved, 'FOLLOWER proved the pairing code');

const res = await callExtension('close_tabs', { tab_ids: [1, 2, 3] });
assert(res?.pong === true, 'FOLLOWER call is proxied through the owner and back');
assert(res?.echoAction === 'close_tabs', 'FOLLOWER forwarded the correct action to the owner');

console.error(failures === 0 ? '\nFOLLOWER PATH: ALL PASS' : `\nFOLLOWER PATH: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
