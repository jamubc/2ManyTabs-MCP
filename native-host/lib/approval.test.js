import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

const PAGE = 'chrome-extension://ext/approve.html';
const store = {};
const opened = [];
const removed = [];

globalThis.browser = {
  runtime: { getURL: (p) => `chrome-extension://ext${p}` },
  storage: {
    local: {
      get: async (key) => ({ [key]: store[key] }),
      set: async (values) => { Object.assign(store, values); },
    },
  },
  windows: {
    create: async ({ url }) => { opened.push(url); return { id: 100 + opened.length }; },
    remove: async (id) => { removed.push(id); },
  },
};

let askToRun, handleApprovalMessage, handleWindowRemoved, siteOf;

before(async () => {
  ({ askToRun, handleApprovalMessage, handleWindowRemoved, siteOf } = await import('../../extension/lib/approval.js'));
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

function page(id, url = `${PAGE}#${id}`) {
  return {
    request() {
      let reply;
      handleApprovalMessage({ type: 'approval-request', id }, { url }, (r) => { reply = r; });
      return reply;
    },
    answer(answer) {
      handleApprovalMessage({ type: 'approval-answer', id, answer }, { url }, () => {});
    },
  };
}

async function prompt(tab, script = 'document.title', world) {
  const before = opened.length;
  const result = askToRun(tab, script, world);
  result.catch(() => {});
  await settle();
  assert.equal(opened.length, before + 1, 'opened an approval window');
  const id = opened.at(-1).split('#')[1];
  return { id, result, page: page(id), windowId: 100 + opened.length };
}

const tab = { title: 'Bank', url: 'https://bank.test/account' };

describe('askToRun', () => {
  it('names http and https sites only', () => {
    assert.equal(siteOf('https://bank.test/a?b'), 'https://bank.test');
    assert.equal(siteOf('file:///tmp/x.html'), null);
    assert.equal(siteOf('not a url'), null);
  });

  it('shows the script and tab, and runs once when the user allows it', async () => {
    const { result, page: p, windowId } = await prompt(tab, 'document.cookie', 'MAIN');
    assert.deepEqual(p.request(), { title: 'Bank', url: 'https://bank.test/account', site: 'https://bank.test', script: 'document.cookie', world: 'MAIN' });
    p.answer('once');
    await result;
    assert.ok(removed.includes(windowId), 'closed the approval window');
    assert.equal(store.scriptSites, undefined, 'once does not remember the site');
  });

  it('refuses when the user declines', async () => {
    const { result, page: p } = await prompt(tab);
    p.answer('deny');
    await assert.rejects(result, /declined/);
  });

  it('refuses when the user closes the window', async () => {
    const { result, windowId } = await prompt(tab);
    handleWindowRemoved(windowId);
    await assert.rejects(result, /declined/);
  });

  it('ignores answers from any page but the approval page', async () => {
    const { id, result, page: p } = await prompt(tab);
    page(id, 'chrome-extension://ext/popup.html').answer('once');
    let settled = false;
    result.then(() => { settled = true; }, () => { settled = true; });
    await settle();
    assert.equal(settled, false);
    p.answer('deny');
    await assert.rejects(result, /declined/);
  });

  it('remembers a site the user always allows, and stops asking there', async () => {
    const { result, page: p } = await prompt(tab);
    p.answer('always');
    await result;
    assert.deepEqual(store.scriptSites, ['https://bank.test']);
    const count = opened.length;
    await askToRun({ title: 'Other page', url: 'https://bank.test/other' }, '1');
    assert.equal(opened.length, count, 'no window for an allowed site');
  });

  it('never remembers a page without a web site', async () => {
    const { result, page: p } = await prompt({ title: 'Local', url: 'file:///tmp/x.html' });
    assert.equal(p.request().site, null);
    p.answer('always');
    await result;
    assert.deepEqual(store.scriptSites, ['https://bank.test']);
  });

  it('says the request ended once it is answered', async () => {
    const { id, result, page: p } = await prompt({ title: 'Shop', url: 'https://shop.test/' }, '1');
    p.answer('deny');
    await assert.rejects(result, /declined/);
    assert.equal(page(id).request(), null);
  });

  it('serializes concurrent prompts and reuses always-allow for queued calls on the same site', async () => {
    const qTab = { title: 'Queue', url: 'https://queue.test/one' };
    const before = opened.length;
    const first = askToRun(qTab, '1');
    const second = askToRun({ title: 'Queue 2', url: 'https://queue.test/two' }, '2');
    await settle();
    assert.equal(opened.length, before + 1, 'only one approval window opens at a time');
    const id = opened.at(-1).split('#')[1];
    page(id).answer('always');
    await Promise.all([first, second]);
    assert.equal(opened.length, before + 1, 'queued call for the same site does not open a second window');
  });
});
