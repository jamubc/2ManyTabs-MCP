import {
  queryTabs, closeTabs, openTabs, groupTabs, ungroupTabs,
  queryGroups, updateGroup, activateTab, updateTab, getTabText,
  executeScript,
} from '../lib/tab-ops.js';
import { newNonce, proof } from '../lib/pairing.js';

const WS_URL = 'ws://127.0.0.1:9876';
const ALARM_NAME = '2manytabs-mcp-reconnect';
const BROWSER_TYPE = (typeof import.meta !== 'undefined' && import.meta.env?.BROWSER) ? import.meta.env.BROWSER : 'chrome';
const INSTANCE_ID = `${BROWSER_TYPE}_${Math.random().toString(36).slice(2, 8)}`;
const BAD_PAIRING = 4001; // the host rejected our proof
const BAD_HOST = 4002; // the host failed to prove itself

export default defineBackground(() => {
  let ws = null;

  function isAlive() {
    return ws !== null && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING);
  }

  async function connect() {
    const { enabled = true, pairingCode } = await browser.storage.local.get(['enabled', 'pairingCode']);
    if (!enabled) return;
    if (!pairingCode) {
      browser.storage.local.set({ pairing: 'unpaired' });
      return;
    }

    // Nothing from the host is obeyed until it proves it knows the pairing code. The expected
    // proof is ready before connecting, so the check on 'welcome' is synchronous and no
    // message that follows it can be handled while still unauthenticated.
    const myNonce = newNonce();
    const hostProof = await proof(pairingCode, 'host', myNonce);
    let authed = false;

    if (isAlive()) return;

    let socket;
    try {
      const wsUrl = `${WS_URL}?browser=${encodeURIComponent(BROWSER_TYPE)}&instance=${encodeURIComponent(INSTANCE_ID)}`;
      socket = ws = new WebSocket(wsUrl);
    } catch (e) {
      ws = null;
      setStatus(false);
      return;
    }

    socket.onclose = (event) => {
      if (event.code === BAD_PAIRING) browser.storage.local.set({ pairing: 'rejected' });
      if (event.code === BAD_HOST) browser.storage.local.set({ pairing: 'untrusted-host' });
      if (ws === socket) ws = null;
      setStatus(false);
      setTimeout(() => { if (!isAlive()) connect(); }, 2000);
    };

    socket.onerror = () => {
    };

    socket.onmessage = async (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }

      if (!authed) {
        if (msg.type === 'challenge' && typeof msg.nonce === 'string') {
          socket.send(JSON.stringify({ type: 'auth', nonce: myNonce, proof: await proof(pairingCode, 'client', msg.nonce) }));
        } else if (msg.type === 'welcome' && msg.proof === hostProof) {
          authed = true;
          browser.storage.local.set({ pairing: 'paired' });
          setStatus(true);
        } else {
          socket.close(BAD_HOST, 'Host did not prove the pairing code');
        }
        return;
      }

      if (msg.type === 'status') {
        browser.storage.local.set({ peers: { self: msg.self, agents: msg.agents, browsers: msg.browsers } });
        return;
      }
      if (msg.type === 'activity') {
        browser.storage.local.set({ activity: { target: msg.target, action: msg.action, agent: msg.agent, at: msg.at } });
        return;
      }

      let result, error;
      try {
        result = await dispatch(msg);
      } catch (err) {
        error = err.message;
      }

      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ id: msg.id, result, error }));
      }
    };
  }

  function setStatus(connected) {
    browser.storage.local.set({ connected, lastUpdate: Date.now(), ...(connected ? {} : { peers: null }) });
  }

  browser.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME && !isAlive()) connect();
  });

  browser.runtime.onInstalled.addListener(() => {
    browser.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
    browser.storage.local.get('enabled', (res) => {
      if (res.enabled === undefined) browser.storage.local.set({ enabled: true });
      connect();
    });
  });

  browser.runtime.onStartup.addListener(() => {
    connect();
  });

  function disconnect() {
    if (ws) {
      ws.onclose = null;
      ws.close();
      ws = null;
    }
    setStatus(false);
  }

  browser.storage.onChanged.addListener((changes, namespace) => {
    if (namespace !== 'local') return;
    if (changes.pairingCode) {
      disconnect();
      connect();
    } else if (changes.enabled !== undefined) {
      if (changes.enabled.newValue) {
        connect();
      } else {
        disconnect();
      }
    }
  });

  async function dispatch(msg) {
    switch (msg.action) {
      case 'query_tabs':    return queryTabs();
      case 'close_tabs':    return closeTabs(msg.tab_ids);
      case 'open_tabs':     return openTabs(msg.urls);
      case 'group_tabs':    return groupTabs(msg.tab_ids, msg.group_id, msg.title, msg.color);
      case 'ungroup_tabs':  return ungroupTabs(msg.tab_ids);
      case 'query_groups':  return queryGroups();
      case 'update_group':  return updateGroup(msg.group_id, msg.title, msg.color, msg.collapsed);
      case 'activate_tab':    return activateTab(msg.tab_id);
      case 'update_tab':      return updateTab(msg.tab_id, msg.url, msg.pinned, msg.muted);
      case 'get_tab_text':    return getTabText(msg.tab_id);
      case 'execute_script':
        // The host refuses this for Chrome too; the extension must not rely on that.
        if (BROWSER_TYPE !== 'firefox') throw new Error('execute_script is only available in Firefox.');
        return executeScript(msg.tab_id, msg.script, msg.world);
      case 'ping':            return { pong: true };
      default:
        throw new Error(`Unknown action: ${msg.action}`);
    }
  }

  connect();
});
