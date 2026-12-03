import { SCRIPT_SITES_KEY, siteOf } from './permissions.js';

export { siteOf };

export const APPROVAL_TIMEOUT_MS = 120_000;
export const APPROVAL_PAGE = '/approve.html';

const pending = new Map();
let lastId = 0;
let queue = Promise.resolve();

async function askOnce(tab, script, world) {
  const site = siteOf(tab.url);
  const { [SCRIPT_SITES_KEY]: sites = [] } = await browser.storage.local.get(SCRIPT_SITES_KEY);
  if (site && sites.includes(site)) return;

  const id = String(++lastId);
  const entry = {
    windowId: null,
    request: { title: tab.title ?? '', url: tab.url ?? '', site, script, world: world === 'MAIN' ? 'MAIN' : 'ISOLATED' },
  };
  pending.set(id, entry);

  const answer = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve('timeout'), APPROVAL_TIMEOUT_MS);
    entry.answer = (value) => {
      clearTimeout(timer);
      resolve(value);
    };
    browser.windows.create({ url: browser.runtime.getURL(`${APPROVAL_PAGE}#${id}`), type: 'popup', width: 560, height: 600 })
      .then((win) => { entry.windowId = win.id; }, () => entry.answer('deny'));
  });

  pending.delete(id);
  if (entry.windowId !== null) browser.windows.remove(entry.windowId).catch(() => {});

  if (answer === 'always' && site) {
    const { [SCRIPT_SITES_KEY]: now = [] } = await browser.storage.local.get(SCRIPT_SITES_KEY);
    if (!now.includes(site)) await browser.storage.local.set({ [SCRIPT_SITES_KEY]: [...now, site] });
  }
  if (answer === 'once' || answer === 'always') return;
  throw new Error(answer === 'timeout'
    ? 'The user did not answer the request to run this script within 2 minutes, so it did not run.'
    : 'The user declined to run this script.');
}

export function askToRun(tab, script, world) {
  const run = queue.then(() => askOnce(tab, script, world));
  queue = run.catch(() => {});
  return run;
}

export function handleApprovalMessage(msg, sender, sendResponse) {
  const pageUrl = browser.runtime.getURL(APPROVAL_PAGE);
  if (sender?.url !== pageUrl && !sender?.url?.startsWith(`${pageUrl}#`)) return;
  const entry = pending.get(msg?.id);
  if (msg?.type === 'approval-answer') entry?.answer(msg.answer);
  sendResponse(msg?.type === 'approval-request' ? (entry?.request ?? null) : true);
}

export function handleWindowRemoved(windowId) {
  for (const entry of pending.values()) {
    if (entry.windowId === windowId) entry.answer('deny');
  }
}
