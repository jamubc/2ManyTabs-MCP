import { PAGE_ACCESS, RUN_SCRIPTS_KEY, siteOf, userScriptsAvailable } from './permissions.js';

const RESTRICTED_URL = /^(chrome|chrome-extension|edge|brave|opera|vivaldi|devtools|moz-extension|about|view-source):/i;

function normalizeTabUrl(url) {
  if (/^\s*javascript:/i.test(url)) {
    throw new Error('javascript: URLs are not permitted.');
  }
  return /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
}

function assertApprovedTarget(tab, expected) {
  if (!expected) return;
  if (expected.site) {
    if (siteOf(tab.url) !== expected.site) {
      throw new Error('The tab navigated to another page while waiting for approval, so the script did not run.');
    }
    return;
  }
  if (expected.url && (tab.url || '') !== expected.url) {
    throw new Error('The tab navigated to another page while waiting for approval, so the script did not run.');
  }
}

async function requirePageAccess() {
  if (!(await browser.permissions.contains(PAGE_ACCESS))) {
    throw new Error('Reading pages is off. The user can turn on "Read pages" in the 2ManyTabs MCP extension popup.');
  }
}

async function requireRunScripts() {
  await requirePageAccess();
  const { [RUN_SCRIPTS_KEY]: allowed } = await browser.storage.local.get(RUN_SCRIPTS_KEY);
  if (allowed !== true) {
    throw new Error('Running scripts is off. The user can turn on "Run scripts" in the 2ManyTabs MCP extension popup.');
  }
}

function hasTabGroups() {
  return typeof browser !== 'undefined' && !!browser.tabGroups;
}

function requireTabGroups() {
  if (!hasTabGroups()) {
    throw new Error('Tab groups are not supported in this browser.');
  }
}

export async function queryTabs() {
  const tabs = await browser.tabs.query({});
  return tabs.map(t => ({
    id:       t.id,
    windowId: t.windowId,
    groupId:  t.groupId,
    index:    t.index,
    title:    t.title   ?? '',
    url:      t.url     ?? '',
    active:   t.active,
    pinned:   t.pinned,
    audible:  t.audible,
    status:   t.status,
    lastAccessed: t.lastAccessed,
    incognito: t.incognito,
  }));
}

async function liveIds(tabIds) {
  const live = new Set((await browser.tabs.query({})).map(t => t.id));
  return tabIds.filter(id => live.has(id));
}

export async function closeTabs(tabIds) {
  if (!Array.isArray(tabIds) || tabIds.length === 0) return { closed: 0 };
  const ids = await liveIds(tabIds);
  if (ids.length > 0) await browser.tabs.remove(ids);
  return { closed: ids.length };
}

export async function openTabs(urls) {
  if (!Array.isArray(urls) || urls.length === 0) return { opened: 0 };

  const createPromises = urls.map(url => {
    const finalUrl = normalizeTabUrl(url);
    return browser.tabs.create({ url: finalUrl, active: false });
  });

  await Promise.all(createPromises);
  return { opened: urls.length };
}

async function lastFocusedWindowId() {
  try {
    return (await browser.windows.getLastFocused()).id;
  } catch {
    return null;
  }
}

// Put the person back where they were: the tab they were on in each window,
// and the window they were in.
async function restoreFocus(activeIds, focusedWindowId) {
  const live = new Map((await browser.tabs.query({})).map(t => [t.id, t]));
  for (const id of activeIds) {
    const tab = live.get(id);
    if (tab && !tab.active) await browser.tabs.update(id, { active: true });
  }
  if (focusedWindowId != null && (await lastFocusedWindowId()) !== focusedWindowId) {
    await browser.windows.update(focusedWindowId, { focused: true });
  }
}

// A tab group lives in one window, and tabs.group() moves every tab it is
// given into one window (the current one by default). Called on tabs from
// several windows, that pulls the user's whole browser into one window while
// they are using it. So group each window's tabs in that window, with the same
// title and color, and leave the user on the tab they were on.
export async function groupTabs(tabIds, groupId, title, color) {
  requireTabGroups();

  if (!Array.isArray(tabIds) || tabIds.length === 0) {
    throw new Error('Provide at least one tab ID to group.');
  }

  const all = await browser.tabs.query({});
  const byId = new Map(all.map(t => [t.id, t]));
  const ids = tabIds.filter(id => byId.has(id));
  if (ids.length === 0) {
    throw new Error('None of the provided tab IDs are valid/open.');
  }

  const focusedWindowId = await lastFocusedWindowId();
  const activeIds = all.filter(t => t.active).map(t => t.id);

  const given = {};
  if (title) given.title = title;
  if (color) given.color = color;

  // Adding to an existing group: tabs in its window join it; tabs in other
  // windows get a matching group of their own.
  let joinWindowId;
  let style = given;
  if (typeof groupId === 'number') {
    const existing = await browser.tabGroups.get(groupId);
    joinWindowId = existing.windowId;
    style = { title: existing.title, color: existing.color, ...given };
  }

  const byWindow = new Map();
  for (const id of ids) {
    const windowId = byId.get(id).windowId;
    if (!byWindow.has(windowId)) byWindow.set(windowId, []);
    byWindow.get(windowId).push(id);
  }

  const groupIds = [];
  for (const [windowId, windowTabIds] of byWindow) {
    const joining = joinWindowId !== undefined && windowId === joinWindowId;
    const options = { tabIds: windowTabIds };
    if (joining) options.groupId = groupId;
    else if (typeof windowId === 'number') options.createProperties = { windowId };
    const resultGroupId = await browser.tabs.group(options);

    const update = joining ? given : style;
    if (Object.keys(update).length > 0) {
      await browser.tabGroups.update(resultGroupId, update);
    }
    groupIds.push(resultGroupId);
  }

  await restoreFocus(activeIds, focusedWindowId);

  return { groupId: groupIds[0], groupIds, grouped: ids.length, windows: byWindow.size };
}

// Moving tabs between windows, only when asked for: groupTabs never does it.
// Everything is checked before the first tab moves, so a refusal changes nothing.
export async function moveTabs(tabIds, windowId, groupId) {
  if (!Array.isArray(tabIds) || tabIds.length === 0) {
    throw new Error('Provide at least one tab ID to move.');
  }
  const toGroup = typeof groupId === 'number';
  if (toGroup === (typeof windowId === 'number')) {
    throw new Error('Provide either window_id or group_id as the target, not both.');
  }
  if (toGroup) requireTabGroups();

  const all = await browser.tabs.query({});
  const asked = new Set(tabIds);
  const live = all.filter(t => asked.has(t.id));
  if (live.length === 0) {
    throw new Error('None of the provided tab IDs are valid/open.');
  }

  const targetWindowId = toGroup ? (await browser.tabGroups.get(groupId)).windowId : windowId;
  const inTarget = all.find(t => t.windowId === targetWindowId);
  if (!inTarget) throw new Error(`Window ${targetWindowId} is not open.`);

  const arrived = t => t.windowId === targetWindowId && (!toGroup || t.groupId === groupId);
  const moving = new Set(live.filter(t => !arrived(t)).map(t => t.id));
  const ids = [...asked].filter(id => moving.has(id));
  const movingTabs = live.filter(t => moving.has(t.id));

  const pinned = movingTabs.filter(t => t.pinned).map(t => t.id);
  if (pinned.length > 0) {
    throw new Error(`Moving would unpin pinned tabs (${pinned.join(', ')}). Leave them out, or unpin them first. Nothing was moved.`);
  }
  if (movingTabs.some(t => !!t.incognito !== !!inTarget.incognito)) {
    throw new Error('Tabs cannot move between private and normal windows. Nothing was moved.');
  }

  // Windows left without tabs close, so there is nothing to go back to in them.
  const staying = new Set(all.filter(t => !moving.has(t.id)).map(t => t.windowId));
  const closing = new Set(movingTabs.map(t => t.windowId).filter(id => id !== targetWindowId && !staying.has(id)));
  const focusedWindowId = await lastFocusedWindowId();
  const activeIds = all.filter(t => t.active && !moving.has(t.id)).map(t => t.id);

  if (ids.length > 0) {
    if (toGroup) await browser.tabs.group({ tabIds: ids, groupId });
    else await browser.tabs.move(ids, { windowId, index: -1 });
    await restoreFocus(activeIds, closing.has(focusedWindowId) ? null : focusedWindowId);

    const missed = (await browser.tabs.query({})).filter(t => moving.has(t.id) && !arrived(t));
    if (missed.length > 0) {
      throw new Error(`The browser did not move ${missed.length} of ${ids.length} tab(s): ${missed.map(t => t.id).join(', ')}.`);
    }
  }

  return {
    moved: ids.length,
    skipped: asked.size - ids.length,
    windowId: targetWindowId,
    ...(toGroup ? { groupId } : {}),
    windowsClosed: closing.size,
  };
}

export async function ungroupTabs(tabIds) {
  requireTabGroups();

  if (!Array.isArray(tabIds) || tabIds.length === 0) {
    throw new Error('Provide at least one tab ID to ungroup.');
  }
  const ids = await liveIds(tabIds);
  if (ids.length > 0) {
    await browser.tabs.ungroup(ids);
  }
  return { ungrouped: ids.length };
}

export async function queryGroups() {
  requireTabGroups();

  const groups = await browser.tabGroups.query({});
  return groups.map(g => ({
    id:        g.id,
    windowId:  g.windowId,
    title:     g.title ?? '',
    color:     g.color,
    collapsed: g.collapsed,
  }));
}

export async function updateGroup(groupId, title, color, collapsed) {
  requireTabGroups();

  if (typeof groupId !== 'number') {
    throw new Error('Provide a numeric group ID.');
  }
  const updateObj = {};
  if (title !== undefined) updateObj.title = title;
  if (color !== undefined) updateObj.color = color;
  if (collapsed !== undefined) updateObj.collapsed = collapsed;

  await browser.tabGroups.update(groupId, updateObj);
  return { updated: groupId };
}

export async function activateTab(tabId) {
  if (typeof tabId !== 'number') {
    throw new Error('Provide a numeric tab ID.');
  }
  const tab = await browser.tabs.get(tabId);
  if (!tab) {
    throw new Error(`Tab with ID ${tabId} not found.`);
  }

  await browser.tabs.update(tabId, { active: true });
  await browser.windows.update(tab.windowId, { focused: true });

  return { activated: tabId };
}

export async function updateTab(tabId, url, pinned, muted) {
  if (typeof tabId !== 'number') {
    throw new Error('Provide a numeric tab ID.');
  }

  const updateObj = {};
  if (url !== undefined) {
    updateObj.url = normalizeTabUrl(url);
  }
  if (pinned !== undefined) updateObj.pinned = pinned;
  if (muted !== undefined) updateObj.muted = muted;

  await browser.tabs.update(tabId, updateObj);
  return { updated: tabId };
}

export async function getTabText(tabId) {
  if (typeof tabId !== 'number') {
    throw new Error('Provide a numeric tab ID.');
  }

  await requirePageAccess();

  const tab = await browser.tabs.get(tabId);
  if (!tab) {
    throw new Error(`Tab with ID ${tabId} not found.`);
  }

  const url = tab.url || '';
  if (RESTRICTED_URL.test(url)) {
    throw new Error('Scripting is not permitted on restricted system URLs.');
  }

  if (!browser.scripting) {
    throw new Error('Page text extraction is not supported in this browser.');
  }

  const results = await browser.scripting.executeScript({
    target: { tabId },
    func: () => document.body ? document.body.innerText : ''
  });

  if (!results || results.length === 0) {
    return { text: '' };
  }

  return { text: results[0].result || '' };
}

export async function scriptTarget(tabId, script) {
  if (typeof tabId !== 'number') {
    throw new Error('Provide a numeric tab ID.');
  }

  if (typeof script !== 'string' || !script.trim()) {
    throw new Error('Provide a non-empty script string to execute.');
  }

  await requireRunScripts();

  const tab = await browser.tabs.get(tabId);
  if (!tab) {
    throw new Error(`Tab with ID ${tabId} not found.`);
  }

  const url = tab.url || '';
  if (RESTRICTED_URL.test(url)) {
    throw new Error('Scripting is not permitted on restricted system URLs.');
  }

  return tab;
}

export async function executeScript(tabId, script, world = 'ISOLATED', expected = null) {
  const tab = await scriptTarget(tabId, script);
  assertApprovedTarget(tab, expected);

  if (!browser.scripting) {
    throw new Error('Scripting is not supported in this browser.');
  }

  const targetWorld = world === 'MAIN' ? 'MAIN' : 'ISOLATED';

  const results = await browser.scripting.executeScript({
    target: { tabId },
    world: targetWorld,
    func: async (code, target) => {
      try {
        if (target?.site) {
          if (location.origin !== target.site) {
            return { success: false, error: 'The tab navigated to another site before the script could run.' };
          }
        } else if (target?.url) {
          if (location.href !== target.url) {
            return { success: false, error: 'The tab URL changed before the script could run.' };
          }
        }
        let fn;
        try {
          fn = new Function(`return (async () => (\n${code}\n))()`);
        } catch {
          fn = new Function(`return (async () => {\n${code}\n})()`);
        }
        const val = await fn();
        const json = val === undefined ? undefined : JSON.stringify(val);
        return {
          success: true,
          result: json === undefined ? null : JSON.parse(json),
        };
      } catch (err) {
        return {
          success: false,
          error: err.stack || err.message || String(err),
        };
      }
    },
    args: [script, expected],
  });

  if (!results || results.length === 0) {
    return { success: false, error: 'No execution result returned from browser.' };
  }

  return results[0].result;
}

const SETTLE =
  '.then((value) => { try { const json = value === undefined ? undefined : JSON.stringify(value); ' +
  'return { success: true, result: json === undefined ? null : JSON.parse(json) }; } ' +
  'catch (err) { return { success: false, error: String(err) }; } }, ' +
  '(err) => ({ success: false, error: String((err && (err.stack || err.message)) || err) }))';

export function requireUserScripts() {
  if (!userScriptsAvailable()) {
    throw new Error('The browser is not letting 2ManyTabs MCP run scripts. Running scripts requires Chrome 135 or newer; ' +
      'the user can turn on "Allow User Scripts" on the extension\'s details page (or Developer mode in Chrome 135-137).');
  }
}

export async function executeUserScript(tabId, script, world = 'ISOLATED', expected = null) {
  const tab = await scriptTarget(tabId, script);
  assertApprovedTarget(tab, expected);
  requireUserScripts();

  const guard = expected?.site
    ? `if (location.origin !== ${JSON.stringify(expected.site)}) throw new Error('The tab navigated to another site before the script could run.');\n`
    : expected?.url
      ? `if (location.href !== ${JSON.stringify(expected.url)}) throw new Error('The tab URL changed before the script could run.');\n`
      : '';

  const run = async (code) => {
    try {
      const results = await browser.userScripts.execute({
        target: { tabId },
        world: world === 'MAIN' ? 'MAIN' : 'USER_SCRIPT',
        injectImmediately: true,
        js: [{ code }],
      });
      return results?.[0];
    } catch (err) {
      return { error: err.message };
    }
  };

  let ran = await run(`(async () => {\n${guard}return (\n${script}\n);\n})()${SETTLE}`);
  const shouldRetry = !ran || (ran.error ? /SyntaxError/i.test(ran.error) : ran.result == null);
  if (shouldRetry) {
    ran = await run(`(async () => {\n${guard}${script}\n})()${SETTLE}`);
  }

  if (ran?.error) return { success: false, error: ran.error };
  return ran?.result ?? { success: false, error: 'No execution result returned from browser.' };
}
