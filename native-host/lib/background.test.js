import { describe, it, before, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

function makeBrowser() {
  return {
    alarms: {
      create: () => {},
      onAlarm: { addListener: () => {} },
    },
    runtime: {
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
    },
    storage: {
      local: {
        get: (_k, cb) => { if (cb) cb({}); return Promise.resolve({}); },
        set: () => Promise.resolve(),
      },
      onChanged: { addListener: () => {} },
    },
    tabs: {
      query: async () => [],
      get: async () => null,
      remove: async () => {},
      group: async () => 0,
      ungroup: async () => {},
      update: async () => {},
      create: async () => {},
    },
    tabGroups: {
      query: async () => [],
      update: async () => {},
    },
    scripting: {
      executeScript: async () => [{ result: '' }],
    },
    windows: {
      update: async () => {},
    },
    permissions: {
      contains: async () => true,
    },
  };
}

globalThis.browser = makeBrowser();

globalThis.WebSocket = class {
  static OPEN = 1;
  static CONNECTING = 0;
  constructor() { this.readyState = 3; }
  close() {}
};

let queryTabs, openTabs, groupTabs, moveTabs, updateGroup, updateTab, getTabText, executeScript, executeUserScript;

before(async () => {
  const bg = await import('../../extension/lib/tab-ops.js');
  queryTabs = bg.queryTabs;
  openTabs = bg.openTabs;
  groupTabs = bg.groupTabs;
  moveTabs = bg.moveTabs;
  updateGroup = bg.updateGroup;
  updateTab = bg.updateTab;
  getTabText = bg.getTabText;
  executeScript = bg.executeScript;
  executeUserScript = bg.executeUserScript;
});

describe('queryTabs', () => {
  it('passes lastAccessed through, and leaves it undefined when the browser omits it', async () => {
    browser.tabs.query = async () => [
      { id: 1, windowId: 1, title: 'A', url: 'https://a.test/', lastAccessed: 1760000000000 },
      { id: 2, windowId: 1, title: 'B', url: 'https://b.test/' },
    ];
    const tabs = await queryTabs();
    assert.equal(tabs[0].lastAccessed, 1760000000000);
    assert.equal(tabs[1].lastAccessed, undefined);
  });

  it('passes incognito through, so private-window tabs can be left out of records', async () => {
    browser.tabs.query = async () => [{ id: 1, windowId: 1, incognito: true }, { id: 2, windowId: 2, incognito: false }];
    const tabs = await queryTabs();
    assert.deepEqual(tabs.map((t) => t.incognito), [true, false]);
  });
});

describe('groupTabs', () => {
  it('throws when tabIds is empty', async () => {
    await assert.rejects(() => groupTabs([], undefined, undefined, undefined), /at least one/);
  });

  it('throws when no tab IDs are live', async () => {
    browser.tabs.query = async () => [{ id: 99 }];
    await assert.rejects(() => groupTabs([1, 2], undefined, undefined, undefined), /valid\/open/);
  });

  it('groups live tabs and returns groupId', async () => {
    browser.tabs.query = async () => [{ id: 1 }, { id: 2 }];
    browser.tabs.group = async ({ tabIds }) => { assert.deepEqual(tabIds, [1, 2]); return 42; };
    browser.tabGroups.update = async () => {};
    const result = await groupTabs([1, 2, 999], undefined, undefined, undefined);
    assert.equal(result.groupId, 42);
  });

  it('applies title and color when provided', async () => {
    browser.tabs.query = async () => [{ id: 5 }];
    browser.tabs.group = async () => 7;
    let updateArgs;
    browser.tabGroups.update = async (id, obj) => { updateArgs = { id, obj }; };
    await groupTabs([5], undefined, 'Work', 'blue');
    assert.deepEqual(updateArgs, { id: 7, obj: { title: 'Work', color: 'blue' } });
  });

  it('skips tabGroups.update when no title or color', async () => {
    browser.tabs.query = async () => [{ id: 3 }];
    browser.tabs.group = async () => 8;
    let called = false;
    browser.tabGroups.update = async () => { called = true; };
    await groupTabs([3], undefined, undefined, undefined);
    assert.equal(called, false);
  });

  it('keeps tabs in their own windows: one matching group per window', async () => {
    browser.tabs.query = async () => [
      { id: 1, windowId: 10 }, { id: 2, windowId: 20 }, { id: 3, windowId: 10 },
    ];
    const groupCalls = [];
    browser.tabs.group = async (opts) => { groupCalls.push(opts); return 100 + groupCalls.length; };
    const updates = [];
    browser.tabGroups.update = async (id, obj) => { updates.push({ id, obj }); };
    const result = await groupTabs([1, 2, 3], undefined, 'Read later', 'purple');
    assert.deepEqual(groupCalls, [
      { tabIds: [1, 3], createProperties: { windowId: 10 } },
      { tabIds: [2], createProperties: { windowId: 20 } },
    ]);
    assert.deepEqual(updates.map(u => u.obj), [
      { title: 'Read later', color: 'purple' },
      { title: 'Read later', color: 'purple' },
    ]);
    assert.deepEqual(result, { groupId: 101, groupIds: [101, 102], grouped: 3, windows: 2 });
  });

  it('adds to an existing group only in its window, and copies its look elsewhere', async () => {
    browser.tabs.query = async () => [{ id: 1, windowId: 10 }, { id: 2, windowId: 20 }];
    browser.tabGroups.get = async () => ({ windowId: 10, title: 'Work', color: 'blue' });
    const groupCalls = [];
    browser.tabs.group = async (opts) => { groupCalls.push(opts); return opts.groupId ?? 55; };
    const updates = [];
    browser.tabGroups.update = async (id, obj) => { updates.push({ id, obj }); };
    await groupTabs([1, 2], 7, undefined, undefined);
    assert.deepEqual(groupCalls, [
      { tabIds: [1], groupId: 7 },
      { tabIds: [2], createProperties: { windowId: 20 } },
    ]);
    assert.deepEqual(updates, [{ id: 55, obj: { title: 'Work', color: 'blue' } }]);
  });

  it('puts the user back on the tab and window they were on', async () => {
    let state = [
      { id: 1, windowId: 10, active: true }, { id: 2, windowId: 10, active: false },
    ];
    browser.tabs.query = async () => state;
    browser.tabs.group = async () => {
      // Simulate a browser that switched the active tab while grouping.
      state = [{ id: 1, windowId: 10, active: false }, { id: 2, windowId: 10, active: true }];
      return 9;
    };
    browser.tabGroups.update = async () => {};
    const focused = [10, 20];
    browser.windows.getLastFocused = async () => ({ id: focused.shift() });
    const activated = [];
    browser.tabs.update = async (id, props) => { activated.push({ id, props }); };
    const focusedWindows = [];
    browser.windows.update = async (id, props) => { focusedWindows.push({ id, props }); };
    await groupTabs([2], undefined, undefined, undefined);
    assert.deepEqual(activated, [{ id: 1, props: { active: true } }]);
    assert.deepEqual(focusedWindows, [{ id: 10, props: { focused: true } }]);
    delete browser.windows.getLastFocused;
  });
});

describe('moveTabs', () => {
  // A small browser with windows 10 and 20, and group 7 ("Work") in window 20.
  // Like a real one, it activates another tab when the active tab leaves a
  // window, and drops a window once it has no tabs.
  function fakeWindows(tabs, focusedWindow = 10) {
    const state = { tabs: tabs.map(t => ({ groupId: -1, active: false, pinned: false, incognito: false, ...t })), focusedWindow };
    const leave = (ids, windowId, groupId) => {
      for (const id of ids) Object.assign(state.tabs.find(t => t.id === id), { windowId, groupId, active: false });
      for (const w of new Set(state.tabs.map(t => t.windowId))) {
        const inWindow = state.tabs.filter(t => t.windowId === w);
        if (!inWindow.some(t => t.active)) inWindow[0].active = true;
      }
      if (!state.tabs.some(t => t.windowId === state.focusedWindow)) state.focusedWindow = windowId;
    };
    const saved = { tabs: browser.tabs, tabGroups: browser.tabGroups, windows: browser.windows };
    browser.tabs = {
      ...saved.tabs,
      query: async () => state.tabs.map(t => ({ ...t })),
      move: async (ids, { windowId }) => leave([].concat(ids), windowId, -1),
      group: async ({ tabIds, groupId }) => { leave(tabIds, 20, groupId); state.focusedWindow = 20; return groupId; },
      update: async (id, { active }) => {
        const tab = state.tabs.find(t => t.id === id);
        for (const t of state.tabs) if (active && t.windowId === tab.windowId) t.active = t.id === id;
      },
    };
    browser.tabGroups = { ...saved.tabGroups, get: async () => ({ id: 7, windowId: 20, title: 'Work', color: 'blue' }) };
    browser.windows = {
      getLastFocused: async () => ({ id: state.focusedWindow }),
      update: async (id) => {
        if (!state.tabs.some(t => t.windowId === id)) throw new Error(`No window with id: ${id}.`);
        state.focusedWindow = id;
      },
    };
    restore = () => Object.assign(browser, saved);
    state.windowOf = (id) => state.tabs.find(t => t.id === id).windowId;
    state.activeIn = (w) => state.tabs.filter(t => t.windowId === w && t.active).map(t => t.id);
    return state;
  }
  let restore = () => {};
  afterEach(() => restore());

  const twoWindows = () => [
    { id: 1, windowId: 10, active: true }, { id: 2, windowId: 10 }, { id: 3, windowId: 10 },
    { id: 4, windowId: 20, active: true, groupId: 7 },
  ];

  it('moves tabs to another window', async () => {
    const state = fakeWindows(twoWindows());
    const result = await moveTabs([2, 3], 20, undefined);
    assert.deepEqual([state.windowOf(2), state.windowOf(3)], [20, 20]);
    assert.deepEqual(result, { moved: 2, skipped: 0, windowId: 20, windowsClosed: 0 });
  });

  it('moves tabs into a group in another window', async () => {
    const state = fakeWindows(twoWindows());
    const result = await moveTabs([2], undefined, 7);
    assert.equal(state.windowOf(2), 20);
    assert.equal(state.tabs.find(t => t.id === 2).groupId, 7);
    assert.deepEqual(result, { moved: 1, skipped: 0, windowId: 20, groupId: 7, windowsClosed: 0 });
  });

  it('needs exactly one target', async () => {
    const state = fakeWindows(twoWindows());
    await assert.rejects(() => moveTabs([2], undefined, undefined), /either window_id or group_id/);
    await assert.rejects(() => moveTabs([2], 20, 7), /either window_id or group_id/);
    assert.equal(state.windowOf(2), 10);
  });

  it('refuses an empty list and ids that are all closed', async () => {
    fakeWindows(twoWindows());
    await assert.rejects(() => moveTabs([], 20, undefined), /at least one tab ID/);
    await assert.rejects(() => moveTabs([98, 99], 20, undefined), /valid\/open/);
  });

  it('refuses a window that is not open', async () => {
    fakeWindows(twoWindows());
    await assert.rejects(() => moveTabs([2], 55, undefined), /Window 55 is not open/);
  });

  it('skips closed tabs, repeated ids and tabs already in the target', async () => {
    const state = fakeWindows(twoWindows());
    const result = await moveTabs([2, 2, 4, 99], 20, undefined);
    assert.equal(result.moved, 1);
    assert.equal(result.skipped, 2);
    assert.equal(state.tabs.find(t => t.id === 4).groupId, 7, 'a tab already there keeps its group');
  });

  it('refuses pinned tabs and moves nothing, because a move would unpin them', async () => {
    const state = fakeWindows([...twoWindows(), { id: 5, windowId: 10, pinned: true }]);
    await assert.rejects(() => moveTabs([2, 5], 20, undefined), /pinned.*Nothing was moved/s);
    assert.equal(state.windowOf(2), 10);
  });

  it('refuses to mix private and normal windows and moves nothing', async () => {
    const state = fakeWindows([...twoWindows(), { id: 6, windowId: 30, active: true, incognito: true }]);
    await assert.rejects(() => moveTabs([2, 6], 20, undefined), /private.*Nothing was moved/s);
    assert.equal(state.windowOf(2), 10);
  });

  it('leaves the user on the tab and window they were on', async () => {
    const state = fakeWindows(twoWindows());
    await moveTabs([2], undefined, 7);
    assert.equal(state.focusedWindow, 10);
    assert.deepEqual(state.activeIn(10), [1]);
    assert.deepEqual(state.activeIn(20), [4]);
  });

  it('does not switch the target window to a moved tab that was active', async () => {
    const state = fakeWindows(twoWindows());
    await moveTabs([1], 20, undefined);
    assert.deepEqual(state.activeIn(20), [4]);
  });

  it('reports windows that closed because every tab left, even the focused one', async () => {
    const state = fakeWindows(twoWindows());
    const result = await moveTabs([1, 2, 3], 20, undefined);
    assert.equal(result.windowsClosed, 1);
    assert.equal(state.focusedWindow, 20);
  });

  it('counts only the tabs that really arrived', async () => {
    fakeWindows(twoWindows());
    browser.tabs.move = async () => {};
    await assert.rejects(() => moveTabs([2], 20, undefined), /did not move/);
  });
});

describe('updateGroup', () => {
  it('throws for non-numeric groupId', async () => {
    await assert.rejects(() => updateGroup('bad', undefined, undefined, undefined), /numeric group ID/);
  });

  it('calls tabGroups.update with provided fields only', async () => {
    let called;
    browser.tabGroups.update = async (id, obj) => { called = { id, obj }; };
    await updateGroup(5, 'Docs', undefined, true);
    assert.deepEqual(called, { id: 5, obj: { title: 'Docs', collapsed: true } });
  });

  it('returns updated groupId', async () => {
    browser.tabGroups.update = async () => {};
    const result = await updateGroup(3, 'x', undefined, undefined);
    assert.equal(result.updated, 3);
  });
});

describe('updateTab', () => {
  it('throws for non-numeric tabId', async () => {
    await assert.rejects(() => updateTab('bad', undefined, undefined, undefined), /numeric tab ID/);
  });

  it('prepends https:// when url has no protocol', async () => {
    let updateArgs;
    browser.tabs.update = async (id, obj) => { updateArgs = { id, obj }; };
    await updateTab(1, 'example.com', undefined, undefined);
    assert.equal(updateArgs.obj.url, 'https://example.com');
  });

  it('leaves https:// url unchanged', async () => {
    let updateArgs;
    browser.tabs.update = async (id, obj) => { updateArgs = { id, obj }; };
    await updateTab(1, 'https://example.com', undefined, undefined);
    assert.equal(updateArgs.obj.url, 'https://example.com');
  });

  it('passes pinned and muted through', async () => {
    let updateArgs;
    browser.tabs.update = async (id, obj) => { updateArgs = { id, obj }; };
    await updateTab(2, undefined, true, false);
    assert.equal(updateArgs.obj.pinned, true);
    assert.equal(updateArgs.obj.muted, false);
  });

  it('returns updated tabId', async () => {
    browser.tabs.update = async () => {};
    const result = await updateTab(9, undefined, undefined, undefined);
    assert.equal(result.updated, 9);
  });

  it('rejects javascript: URLs in updateTab and openTabs', async () => {
    await assert.rejects(() => updateTab(9, 'javascript:alert(1)', undefined, undefined), /javascript:/i);
    await assert.rejects(() => openTabs(['javascript:alert(1)']), /javascript:/i);
  });
});

describe('getTabText', () => {
  it('throws for non-numeric tabId', async () => {
    await assert.rejects(() => getTabText('bad'), /numeric tab ID/);
  });

  it('throws when tab not found', async () => {
    browser.tabs.get = async () => null;
    await assert.rejects(() => getTabText(1), /not found/);
  });

  it('refuses without page access, before touching the tab', async () => {
    let touched = false;
    browser.permissions.contains = async (p) => {
      assert.deepEqual(p, { permissions: ['scripting'], origins: ['*://*/*'] });
      return false;
    };
    browser.tabs.get = async () => { touched = true; return { url: 'https://example.com' }; };
    await assert.rejects(() => getTabText(1), /Reading pages is off/);
    assert.equal(touched, false);
    browser.permissions.contains = async () => true;
  });

  it('throws for restricted chrome:// URLs', async () => {
    browser.tabs.get = async () => ({ url: 'chrome://extensions' });
    await assert.rejects(() => getTabText(1), /restricted/);
  });

  it('throws for chrome-extension:// URLs', async () => {
    browser.tabs.get = async () => ({ url: 'chrome-extension://abc/popup.html' });
    await assert.rejects(() => getTabText(1), /restricted/);
  });

  it('throws for edge:// URLs', async () => {
    browser.tabs.get = async () => ({ url: 'edge://settings' });
    await assert.rejects(() => getTabText(1), /restricted/);
  });

  it('returns text from scripting result', async () => {
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => [{ result: 'Hello world' }];
    const result = await getTabText(1);
    assert.equal(result.text, 'Hello world');
  });

  it('returns empty text when scripting result is empty', async () => {
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => [];
    const result = await getTabText(1);
    assert.equal(result.text, '');
  });
});

describe('executeScript', () => {
  before(() => {
    browser.storage.local.get = async () => ({ runScripts: true });
  });

  it('throws when tabId is not a number', async () => {
    await assert.rejects(() => executeScript('1', 'return 1;'), /numeric tab ID/);
  });

  it('throws when script is not a non-empty string', async () => {
    await assert.rejects(() => executeScript(1, ''), /non-empty script string/);
  });

  it('throws when tab is not found', async () => {
    browser.tabs.get = async () => null;
    await assert.rejects(() => executeScript(999, 'return 1;'), /not found/);
  });

  it('refuses without page access', async () => {
    let ran = false;
    browser.permissions.contains = async () => false;
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => { ran = true; return []; };
    await assert.rejects(() => executeScript(1, '1'), /Reading pages is off/);
    assert.equal(ran, false);
    browser.permissions.contains = async () => true;
  });

  it('refuses while "Run scripts" is off, even with page access', async () => {
    let ran = false;
    browser.storage.local.get = async (key) => {
      assert.equal(key, 'runScripts');
      return {};
    };
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => { ran = true; return []; };
    await assert.rejects(() => executeScript(1, '1'), /Running scripts is off/);
    assert.equal(ran, false);
    browser.storage.local.get = async () => ({ runScripts: true });
  });

  it('throws for restricted chrome:// URLs', async () => {
    browser.tabs.get = async () => ({ url: 'chrome://extensions' });
    await assert.rejects(() => executeScript(1, 'return 1;'), /restricted/);
  });

  it('throws for restricted about: URLs', async () => {
    browser.tabs.get = async () => ({ url: 'about:config' });
    await assert.rejects(() => executeScript(1, 'return 1;'), /restricted/);
  });

  it('executes and returns serialized result', async () => {
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => [{ result: { success: true, result: ['img1.png', 'img2.png'] } }];
    const res = await executeScript(1, 'Array.from(document.images).map(i => i.src)');
    assert.equal(res.success, true);
    assert.deepEqual(res.result, ['img1.png', 'img2.png']);
  });

  it('propagates execution errors returned from func', async () => {
    browser.tabs.get = async () => ({ url: 'https://example.com' });
    browser.scripting.executeScript = async () => [{ result: { success: false, error: 'ReferenceError: foo is not defined' } }];
    const res = await executeScript(1, 'foo.bar()');
    assert.equal(res.success, false);
    assert.match(res.error, /ReferenceError/);
  });

  it('refuses when the tab navigated away from the approved site', async () => {
    browser.tabs.get = async () => ({ url: 'https://other.example/page' });
    await assert.rejects(
      () => executeScript(1, '1', 'ISOLATED', { site: 'https://example.com', url: 'https://example.com/' }),
      /navigated to another page/,
    );
  });

  it('handles trailing comments, non-JSON values, and in-page origin changes in func', async () => {
    browser.tabs.get = async () => ({ url: 'https://example.com/a' });
    browser.scripting.executeScript = async ({ func, args }) => {
      const prev = globalThis.location;
      globalThis.location = { origin: 'https://example.com', href: 'https://example.com/a' };
      try {
        return [{ result: await func(...args) }];
      } finally {
        globalThis.location = prev;
      }
    };
    const r1 = await executeScript(1, '42 // trailing comment', 'ISOLATED', { site: 'https://example.com', url: 'https://example.com/a' });
    assert.deepEqual(r1, { success: true, result: 42 });

    const r2 = await executeScript(1, '() => {}');
    assert.deepEqual(r2, { success: true, result: null });

    browser.scripting.executeScript = async ({ func, args }) => {
      const prev = globalThis.location;
      globalThis.location = { origin: 'https://evil.test', href: 'https://evil.test/' };
      try {
        return [{ result: await func(...args) }];
      } finally {
        globalThis.location = prev;
      }
    };
    const r3 = await executeScript(1, '1', 'ISOLATED', { site: 'https://example.com', url: 'https://example.com/a' });
    assert.equal(r3.success, false);
    assert.match(r3.error, /navigated to another site/);
  });
});

const plain = (value) => JSON.parse(JSON.stringify(value));

function userScriptsRunning(context = {}) {
  const calls = [];
  browser.userScripts = {
    getScripts: async () => [],
    execute: async (injection) => {
      calls.push(injection);
      let value;
      try {
        value = vm.runInNewContext(injection.js[0].code, context);
      } catch {
        return [{ result: null }];
      }
      return [{ result: await value }];
    },
  };
  return calls;
}

describe('executeUserScript', () => {
  before(() => {
    browser.storage.local.get = async () => ({ runScripts: true });
    browser.permissions.contains = async () => true;
    browser.tabs.get = async () => ({ url: 'https://example.com' });
  });

  it('runs an expression once and returns its value', async () => {
    const calls = userScriptsRunning({ document: { title: 'Inbox' } });
    assert.deepEqual(plain(await executeUserScript(1, 'document.title')), { success: true, result: 'Inbox' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].world, 'USER_SCRIPT');
    assert.deepEqual(calls[0].target, { tabId: 1 });
  });

  it('runs a function body when the script is not an expression', async () => {
    const calls = userScriptsRunning();
    assert.deepEqual(plain(await executeUserScript(1, 'const a = 2;\nreturn a * 21;')), { success: true, result: 42 });
    assert.equal(calls.length, 2);
  });

  it('awaits a promise and keeps a trailing line comment from breaking the wrapper', async () => {
    userScriptsRunning();
    assert.deepEqual(plain(await executeUserScript(1, 'await Promise.resolve(7) // seven')), { success: true, result: 7 });
  });

  it('never runs a script twice when it throws', async () => {
    const counter = { n: 0 };
    const calls = userScriptsRunning({ counter });
    const res = await executeUserScript(1, "(() => { counter.n++; JSON.parse('not json'); })()");
    assert.equal(res.success, false);
    assert.match(res.error, /SyntaxError/);
    assert.equal(counter.n, 1);
    assert.equal(calls.length, 1);
  });

  it('runs in the page when asked for the MAIN world', async () => {
    const calls = userScriptsRunning();
    await executeUserScript(1, '1', 'MAIN');
    assert.equal(calls[0].world, 'MAIN');
  });

  it('returns the browser error when the script cannot be injected, without retrying', async () => {
    let calls = 0;
    browser.userScripts = {
      getScripts: async () => [],
      execute: async () => { calls++; throw new Error('Cannot access contents of the page.'); },
    };
    assert.deepEqual(await executeUserScript(1, '1'), { success: false, error: 'Cannot access contents of the page.' });
    assert.equal(calls, 1);
  });

  it('returns null instead of failing JSON parse for function or symbol values', async () => {
    userScriptsRunning();
    assert.deepEqual(plain(await executeUserScript(1, '() => {}')), { success: true, result: null });
    assert.deepEqual(plain(await executeUserScript(1, 'Symbol("x")')), { success: true, result: null });
  });

  it('blocks cross-origin and file URL TOCTOU navigation before and inside the page', async () => {
    browser.tabs.get = async () => ({ url: 'https://bank.test/account' });
    const calls = userScriptsRunning({ location: { origin: 'https://bank.test', href: 'https://bank.test/account' } });
    await assert.rejects(
      () => executeUserScript(1, '1', 'ISOLATED', { site: 'https://example.com', url: 'https://example.com/' }),
      /navigated to another page/,
    );
    assert.equal(calls.length, 0);

    browser.tabs.get = async () => ({ url: 'https://example.com/page' });
    userScriptsRunning({ location: { origin: 'https://bank.test', href: 'https://bank.test/account' } });
    const res = await executeUserScript(1, '1', 'ISOLATED', { site: 'https://example.com', url: 'https://example.com/page' });
    assert.equal(res.success, false);
    assert.match(res.error, /navigated to another site/);

    browser.tabs.get = async () => ({ url: 'file:///tmp/a.html' });
    userScriptsRunning({ location: { origin: 'null', href: 'file:///etc/passwd' } });
    const fileRes = await executeUserScript(1, '1', 'ISOLATED', { site: null, url: 'file:///tmp/a.html' });
    assert.equal(fileRes.success, false);
    assert.match(fileRes.error, /URL changed/);
    browser.tabs.get = async () => ({ url: 'https://example.com' });
  });

  it('refuses on Chrome 120-134 where getScripts exists without execute', async () => {
    browser.userScripts = { getScripts: async () => [] };
    await assert.rejects(() => executeUserScript(1, '1'), /Chrome 135/);
  });

  it('says how to allow user scripts when the browser blocks them', async () => {
    delete browser.userScripts;
    await assert.rejects(() => executeUserScript(1, '1'), /Allow User Scripts/);
  });

  it('checks Run scripts before anything else', async () => {
    browser.storage.local.get = async () => ({});
    const calls = userScriptsRunning();
    await assert.rejects(() => executeUserScript(1, '1'), /Running scripts is off/);
    assert.equal(calls.length, 0);
    browser.storage.local.get = async () => ({ runScripts: true });
  });
});
