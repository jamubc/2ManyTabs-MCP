// Test helpers: a throwaway pairing code, and sockets that complete the bridge handshake.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { loadPairingCode, authenticate } from '../lib/auth.js';

export function usePairingFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '2manytabs-pairing-'));
  process.env.MANYTABS_PAIRING_FILE = path.join(dir, 'pairing-code');
  return loadPairingCode();
}

export async function connectPaired(url, options, code, onMessage) {
  const ws = new WebSocket(url, options);
  await authenticate(ws, code, onMessage);
  return ws;
}

// Resolves with the close code once the socket closes.
export const closeCode = (ws) => new Promise((resolve) => ws.on('close', (code) => resolve(code)));
