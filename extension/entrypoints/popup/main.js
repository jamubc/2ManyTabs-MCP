import {
  PAGE_ACCESS, RUN_SCRIPTS_KEY, SCRIPT_SITES_KEY, SCRIPT_ENGINE, USER_SCRIPTS, userScriptsAvailable,
} from '../../lib/permissions.js';

const SVG = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const DEFAULT_BROWSER = import.meta.env?.BROWSER === 'firefox' ? 'Firefox' : 'Chrome';

const ACTION_NAMES = {
  query_tabs: 'list tabs',
  query_groups: 'list groups',
  close_tabs: 'close tabs',
  open_tabs: 'open tabs',
  group_tabs: 'group tabs',
  ungroup_tabs: 'ungroup tabs',
  move_tabs: 'move tabs',
  update_group: 'edit a group',
  activate_tab: 'switch tab',
  update_tab: 'edit a tab',
  get_tab_text: 'read a page',
  execute_script: 'run a script',
};

const state = { peers: null, live: false, drawn: '', activity: null, agentLinks: [], browserLinks: new Map(), eye: null };

function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.append(node);
  return node;
}

function rows(n, cy, gap) {
  return Array.from({ length: n }, (_, i) => cy + (i - (n - 1) / 2) * gap);
}

function renderMap() {
  const { peers, live } = state;
  const key = JSON.stringify({ live, peers });
  if (key === state.drawn) return;
  state.drawn = key;

  const map = document.getElementById('linkMap');
  map.classList.toggle('live', live);

  const agents = live && peers ? Math.max(peers.agents, 1) : 0;
  const shown = live ? Math.min(agents, 4) : 1;
  const browsers = live && peers ? peers.browsers : [{ id: null, name: DEFAULT_BROWSER }];
  const maxNodes = Math.max(shown, browsers.length);
  const height = maxNodes > 3 ? 104 + (maxNodes - 3) * 20 : 104;
  const cy = maxNodes > 3 ? Math.round(height / 2) - 4 : 47;
  const hubX = 133;
  const agentGap = shown <= 3 ? 25 : 18;
  const browserGap = browsers.length <= 2 ? 26 : 20;

  const svg = el('svg', { viewBox: `0 0 270 ${height}`, height });

  el('text', { x: 20, y: cy - 4, 'text-anchor': 'middle', class: 'agent-count' }, svg).textContent = String(agents);
  el('text', { x: 20, y: cy + 9, 'text-anchor': 'middle', class: 'agent-word' }, svg).textContent =
    agents === 1 ? 'agent' : 'agents';

  state.agentLinks = rows(shown, cy, agentGap).map((y) => {
    const d = Math.abs(y - cy) < 0.5 ? `M 48 ${cy} H 112` : `M 48 ${y} C 78 ${y}, 85 ${cy}, 112 ${cy}`;
    const link = el('path', { d, class: 'link agent' }, svg);
    el('circle', { cx: 48, cy: y, r: 4.5, class: 'node-dot agent' }, svg);
    return link;
  });

  state.browserLinks = new Map();
  rows(browsers.length, cy, browserGap).forEach((y, i) => {
    const b = browsers[i];
    const here = Boolean((peers && b.id === peers.self) || !live);
    const d = Math.abs(y - cy) < 0.5 ? `M 155 ${cy} H 211` : `M 155 ${cy} C 180 ${cy}, 184 ${y}, 211 ${y}`;
    const link = el('path', { d, class: `link browser${here ? ' here' : ''}` }, svg);
    if (b.id) state.browserLinks.set(b.id, link);
    const node = el('g', { class: 'node browser' }, svg);
    if (here) el('circle', { cx: 211, cy: y, r: 10, class: 'halo' }, node);
    el('circle', { cx: 211, cy: y, r: 5.5, class: `node-dot browser${here ? ' here' : ''}` }, node);
    el('text', { x: 226, y: y + 4, class: `node-label${here ? ' here' : ''}` }, node).textContent = b.name;
    el('title', {}, node).textContent = peers && b.id === peers.self ? `${b.name}: this browser` : b.name;
    node.addEventListener('mouseenter', () => link.classList.add('hot'));
    node.addEventListener('mouseleave', () => link.classList.remove('hot'));
  });

  state.eye = el('g', { class: 'eye' }, svg);
  el('rect', { x: hubX - 22, y: cy - 17, width: 44, height: 34, rx: 8, class: 'eye-frame' }, state.eye);
  el('circle', { cx: hubX, cy, r: 7, class: 'eye-pupil' }, state.eye);
  el('text', { x: hubX, y: cy + 38, 'text-anchor': 'middle', class: 'mcp-label' }, svg).textContent = 'MCP';

  const names = browsers.map((b) => b.name).join(', ');
  map.setAttribute('aria-label', live ? `${plural(agents, 'agent')} connected to ${names}` : 'Not connected');
  map.replaceChildren(svg);
}

function flash(node) {
  if (!node) return;
  node.classList.add('firing');
  setTimeout(() => node.classList.remove('firing'), 650);
}

function travel(link, kind, delay) {
  if (calm || !link) return;
  const dot = el('circle', { r: 2.5, class: `pulse ${kind}`, visibility: 'hidden' }, link.parentNode);
  const motion = el('animateMotion', { dur: '0.32s', begin: 'indefinite', fill: 'freeze', path: link.getAttribute('d') }, dot);
  setTimeout(() => {
    dot.setAttribute('visibility', 'visible');
    motion.beginElement();
    setTimeout(() => dot.remove(), 340);
  }, delay);
}

function fire(activity) {
  if (!state.live) return;
  const agentLink = state.agentLinks[Math.min(activity.agent ?? 0, state.agentLinks.length - 1)];
  const browserLink = state.browserLinks.get(activity.target);
  flash(agentLink);
  travel(agentLink, 'agent', 0);
  setTimeout(() => flash(state.eye), calm ? 0 : 300);
  setTimeout(() => flash(browserLink), calm ? 0 : 320);
  travel(browserLink, 'browser', 320);
}

function ago(at) {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

function renderLastCall() {
  const row = document.getElementById('lastCall');
  const actionEl = document.getElementById('lastCallAction');
  const timeEl = document.getElementById('lastCallTime');
  const a = state.activity;
  if (!state.live) {
    row.classList.remove('has-activity');
    actionEl.textContent = 'Start an agent with this MCP to connect';
    timeEl.textContent = '';
    return;
  }
  if (!a) {
    row.classList.remove('has-activity');
    actionEl.textContent = 'Waiting for the first call';
    timeEl.textContent = '';
    return;
  }
  const multi = (state.peers?.browsers?.length ?? 0) > 1;
  const where = multi ? state.peers?.browsers.find((b) => b.id === a.target)?.name : null;
  const name = ACTION_NAMES[a.action] ?? a.action.replace(/_/g, ' ');
  row.classList.add('has-activity');
  actionEl.textContent = where ? `${name} in ${where}` : name;
  timeEl.textContent = ago(a.at);
}

async function renderTabs() {
  const tabs = await browser.tabs.query({});
  document.getElementById('tabCount').textContent = tabs.length;
  document.getElementById('tabWord').textContent = tabs.length === 1 ? 'Tab' : 'Tabs';
}

function pairCommand() {
  const command = document.createElement('code');
  command.textContent = `npx -y 2manytabs-mcp-host@${browser.runtime.getManifest().version} pair`;
  return command;
}

function hostVersion() {
  const version = document.createElement('code');
  version.textContent = browser.runtime.getManifest().version;
  return version;
}

// Pairing states the background script records, with the status and hint the popup shows when not connected.
const PAIRING = {
  unpaired: { status: 'Not paired', hint: () => ['Run ', pairCommand(), ' and paste the code it prints'] },
  checking: { status: 'Disconnected', hint: () => ['Waiting for the MCP host to check the code'] },
  paired: { status: 'Disconnected', hint: () => ['Paired with the MCP host'] },
  rejected: { status: 'Wrong code', hint: () => ['The host rejected this code. Get the current one with ', pairCommand()] },
  'update-host': {
    status: 'Update the host',
    hint: () => ['This extension is newer than your MCP host. Set 2manytabs-mcp-host to ', hostVersion(), ' in every MCP client and restart them'],
  },
  'update-extension': {
    status: 'Update the extension',
    hint: () => ['Your MCP host is newer than this extension. Update the extension, or restart the browser to apply a downloaded update'],
  },
  'untrusted-host': {
    status: 'Untrusted host',
    hint: () => ['The MCP host did not prove your pairing code, so the extension ignored it. Update the host if it is older than this extension'],
  },
};

function renderStatus(enabled, connected, pairing) {
  const pill = document.getElementById('statusPill');
  const text = document.getElementById('statusText');
  const toggle = document.getElementById('powerToggle');
  if (toggle.checked !== enabled) toggle.checked = enabled;
  pill.className = 'pill ' + (!enabled ? 'off' : connected ? 'connected' : 'disconnected');
  text.textContent = !enabled ? 'Off' : connected ? 'Connected' : pairing.status;
}

function renderPairing(pairing) {
  document.getElementById('pairHint').replaceChildren(...pairing.hint());
}

async function load() {
  const s = await browser.storage.local.get(['connected', 'enabled', 'peers', 'activity', 'pairing']);
  const enabled = s.enabled !== false;
  state.live = enabled && s.connected === true;
  state.peers = s.peers ?? null;
  state.activity = s.activity ?? null;
  const pairing = PAIRING[s.pairing] ?? PAIRING.unpaired;
  renderStatus(enabled, s.connected === true, pairing);
  renderPairing(pairing);
  renderMap();
  renderLastCall();
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.connected || changes.enabled || changes.peers || changes.pairing) {
    load();
    return;
  }
  if (changes.activity?.newValue) {
    state.activity = changes.activity.newValue;
    renderLastCall();
    fire(state.activity);
  }
});

for (const ev of ['onCreated', 'onRemoved', 'onAttached', 'onDetached']) {
  browser.tabs[ev]?.addListener(() => renderTabs());
}

document.getElementById('powerToggle').addEventListener('change', (e) => {
  browser.storage.local.set({ enabled: e.target.checked });
});

document.getElementById('pairForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('pairInput');
  const code = input.value.trim();
  if (!code) return;
  input.value = '';
  browser.storage.local.set({ pairingCode: code, pairing: 'checking' });
});

const pageAccessToggle = document.getElementById('pageAccessToggle');
const runScriptsToggle = document.getElementById('runScriptsToggle');

const runScriptsHint = document.getElementById('runScriptsHint');
const userScriptsNeeded = document.getElementById('userScriptsNeeded');

document.getElementById('runScriptsRow').hidden = SCRIPT_ENGINE === 'none';

const CHROMIUM_VERSION = Number(navigator.userAgent.match(/Chrom(?:e|ium)\/(\d+)/)?.[1]) || null;

function renderUserScriptsHint() {
  if (CHROMIUM_VERSION !== null && CHROMIUM_VERSION < 135) {
    userScriptsNeeded.textContent = 'Running scripts needs Chrome 135 or newer.';
    return;
  }
  if (CHROMIUM_VERSION !== null && CHROMIUM_VERSION < 138) {
    userScriptsNeeded.replaceChildren('Also turn on ');
    const strong = document.createElement('strong');
    strong.textContent = 'Developer mode';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link-button';
    btn.textContent = 'Open extensions';
    btn.addEventListener('click', () => {
      browser.tabs.create({ url: 'chrome://extensions' }).catch(() => {});
    });
    userScriptsNeeded.append(strong, ' on the extensions page. ', btn);
  }
}

async function renderPageAccess() {
  const readPages = await browser.permissions.contains(PAGE_ACCESS);
  const granted = SCRIPT_ENGINE !== 'userScripts' || await browser.permissions.contains(USER_SCRIPTS);
  const { [RUN_SCRIPTS_KEY]: runScripts, [SCRIPT_SITES_KEY]: sites = [] } =
    await browser.storage.local.get([RUN_SCRIPTS_KEY, SCRIPT_SITES_KEY]);
  const on = readPages && granted && runScripts === true;
  pageAccessToggle.checked = readPages;
  runScriptsToggle.disabled = !readPages;
  runScriptsToggle.checked = on;
  runScriptsHint.textContent = !on
    ? 'Lets agents run JavaScript in a page, as you, after you approve each script. Needs Read pages.'
    : sites.length
      ? `Asks before each script, except on ${sites.length} site${sites.length === 1 ? '' : 's'} you always allowed. Turn off to forget them.`
      : 'Asks before each script.';
  const needsUserScripts = on && SCRIPT_ENGINE === 'userScripts' && !userScriptsAvailable();
  if (needsUserScripts) renderUserScriptsHint();
  userScriptsNeeded.hidden = !needsUserScripts;
}

pageAccessToggle.addEventListener('change', () => {
  // permissions.request must run synchronously inside the click, so no await before it.
  const change = pageAccessToggle.checked
    ? browser.permissions.request(PAGE_ACCESS)
    : browser.permissions.remove(PAGE_ACCESS);
  change.catch(() => {}).finally(renderPageAccess);
});

runScriptsToggle.addEventListener('change', () => {
  const on = runScriptsToggle.checked;
  let grant = Promise.resolve(true);
  if (SCRIPT_ENGINE === 'userScripts') grant = on ? browser.permissions.request(USER_SCRIPTS) : browser.permissions.remove(USER_SCRIPTS);
  grant
    .then((ok) => browser.storage.local.set({ [RUN_SCRIPTS_KEY]: on && ok === true, ...(on ? {} : { [SCRIPT_SITES_KEY]: [] }) }))
    .catch(() => {})
    .finally(renderPageAccess);
});

document.getElementById('openDetails').addEventListener('click', () => {
  browser.tabs.create({ url: `chrome://extensions/?id=${browser.runtime.id}` }).catch(() => {});
});

load();
renderPageAccess();
renderTabs();
setInterval(renderLastCall, 1000);
