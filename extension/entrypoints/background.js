import {
  queryTabs, closeTabs, openTabs, groupTabs, ungroupTabs, moveTabs,
  queryGroups, updateGroup, activateTab, updateTab, getTabText,
  executeScript, executeUserScript, scriptTarget, requireUserScripts,
} from '../lib/tab-ops.js';
import { startHandshake, BAD_PAIRING, BAD_HOST, OTHER_PROTOCOL, PROTOCOL } from '../lib/pairing.js';
import { RUN_SCRIPTS_KEY, SCRIPT_SITES_KEY, SCRIPT_ENGINE, siteOf } from '../lib/permissions.js';
import { askToRun, handleApprovalMessage, handleWindowRemoved } from '../lib/approval.js';

const WS_URL = 'ws://127.0.0.1:9876';
const ALARM_NAME = '2manytabs-mcp-reconnect';
const AUTH_TIMEOUT_MS = 5_000;
const KEEPALIVE_MS = 20_000;
const BROWSER_TYPE = (typeof import.meta !== 'undefined' && import.meta.env?.BROWSER) ? import.meta.env.BROWSER : 'chrome';
const INSTANCE_ID = `${BROWSER_TYPE}_${Math.random().toString(36).slice(2, 8)}`;
const PAIRING_ON_CLOSE = { [BAD_PAIRING]: 'rejected', [BAD_HOST]: 'untrusted-host' };
const NO_SCRIPTS_MSG =
  'Running scripts is not in the Firefox store version of 2ManyTabs MCP, because Mozilla\'s add-on rules do not allow it. ' +
  'Use a Chrome tab, or install the full Firefox build from https://github.com/jamubc/2ManyTabs-MCP/releases.';

export default defineBackground(() => {
  let ws = null;
  let connectSeq = 0;
  let keepaliveTimer = null;

  function stopKeepalive() {
    if (keepaliveTimer !== null) {
      clearInterval(keepaliveTimer);
      keepaliveTimer = null;
    }
  }

  function startKeepalive(socket) {
    stopKeepalive();
    keepaliveTimer = setInterval(() => {
      if (ws === socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'keepalive' }));
      } else {
        stopKeepalive();
      }
    }, KEEPALIVE_MS);
  }

  function isAlive() {
    return ws !== null && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING);
  }

  async function connect() {
    const seq = ++connectSeq;
    const { enabled = true, pairingCode } = await browser.storage.local.get(['enabled', 'pairingCode']);
    if (seq !== connectSeq || !enabled) return;
    if (!pairingCode) {
      browser.storage.local.set({ pairing: 'unpaired' });
      setStatus(false);
      return;
    }

    // Nothing from the host is obeyed until it proves it knows the pairing code.
    const handshake = await startHandshake(pairingCode);

    if (seq !== connectSeq || isAlive()) return;

    let socket;
    try {
      const wsUrl = `${WS_URL}?browser=${encodeURIComponent(BROWSER_TYPE)}&instance=${encodeURIComponent(INSTANCE_ID)}`;
      socket = ws = new WebSocket(wsUrl);
    } catch {
      ws = null;
      setStatus(false);
      return;
    }

    const authTimer = setTimeout(() => {
      if (!handshake.authed && ws === socket) {
        socket.close(BAD_HOST, 'Handshake timed out');
      }
    }, AUTH_TIMEOUT_MS);

    socket.onclose = (event) => {
      clearTimeout(authTimer);
      if (ws === socket) {
        stopKeepalive();
        ws = null;
      }
      if (PAIRING_ON_CLOSE[event.code]) browser.storage.local.set({ pairing: PAIRING_ON_CLOSE[event.code] });
      if (event.code === OTHER_PROTOCOL) {
        browser.storage.local.set({ pairing: handshake.hostProtocol < PROTOCOL ? 'update-host' : 'update-extension' });
      }
      setStatus(false);
      setTimeout(() => { if (!isAlive()) connect(); }, 2000);
    };

    socket.onerror = () => {
    };

    socket.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (handshake.authed) handleHostMessage(socket, msg);
      else pair(socket, handshake, msg, authTimer);
    };
  }

  async function pair(socket, handshake, msg, authTimer) {
    const step = await handshake.receive(msg);
    if (step.send) {
      socket.send(JSON.stringify(step.send));
    } else if (step.reject) {
      clearTimeout(authTimer);
      socket.close(step.reject, 'Host did not prove the pairing code');
    } else {
      clearTimeout(authTimer);
      browser.storage.local.set({ pairing: 'paired' });
      setStatus(true);
      startKeepalive(socket);
    }
  }

  async function handleHostMessage(socket, msg) {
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

  // Taking back page access, from the popup or the browser's settings, also turns scripts off,
  // so granting it again later doesn't silently bring them back.
  if (SCRIPT_ENGINE !== 'none') {
    browser.permissions.onRemoved.addListener(() => {
      browser.storage.local.set({ [RUN_SCRIPTS_KEY]: false, [SCRIPT_SITES_KEY]: [] });
    });

    if (SCRIPT_ENGINE === 'userScripts') {
      browser.permissions.onAdded.addListener((added) => {
        if (added.permissions?.includes('userScripts')) browser.storage.local.set({ [RUN_SCRIPTS_KEY]: true });
      });
    }

    browser.runtime.onMessage.addListener(handleApprovalMessage);
    browser.windows.onRemoved.addListener(handleWindowRemoved);
  }

  async function runScript(msg) {
    if (SCRIPT_ENGINE === 'none') throw new Error(NO_SCRIPTS_MSG);
    const tab = await scriptTarget(msg.tab_id, msg.script);
    if (SCRIPT_ENGINE === 'userScripts') requireUserScripts();
    const expected = { site: siteOf(tab.url), url: tab.url ?? '' };
    await askToRun(tab, msg.script, msg.world);
    return SCRIPT_ENGINE === 'eval'
      ? executeScript(msg.tab_id, msg.script, msg.world, expected)
      : executeUserScript(msg.tab_id, msg.script, msg.world, expected);
  }

  function disconnect() {
    connectSeq++;
    stopKeepalive();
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
      case 'move_tabs':     return moveTabs(msg.tab_ids, msg.window_id, msg.group_id);
      case 'query_groups':  return queryGroups();
      case 'update_group':  return updateGroup(msg.group_id, msg.title, msg.color, msg.collapsed);
      case 'activate_tab':    return activateTab(msg.tab_id);
      case 'update_tab':      return updateTab(msg.tab_id, msg.url, msg.pinned, msg.muted);
      case 'get_tab_text':    return getTabText(msg.tab_id);
      case 'execute_script':   return runScript(msg);
      case 'ping':            return { pong: true };
      default:
        throw new Error(`Unknown action: ${msg.action}`);
    }
  }

  connect();
});
