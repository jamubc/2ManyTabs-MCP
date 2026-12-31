import { startBridge, callExtension, isExtensionConnected, bridgeStatus } from '../bridge.js';
import { usePairingFile, connectPaired } from './pairing.js';

const PORT = Number(process.env.MANYTABS_BRIDGE_PORT) || 9876;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const assert = (cond, msg) => { console.error(cond ? '  ✓' : '  ✗', msg); if (!cond) failures++; };

const code = usePairingFile();
startBridge();
await sleep(300);
assert(bridgeStatus().role === 'owner', 'lone host became OWNER');

const chromeTabsExtra = [];

let chromeMove = null;
const chromeStatus = [];
const chromeActivity = [];
const chromeExt = await connectPaired(`ws://127.0.0.1:${PORT}/?browser=chrome&name=Chrome&instance=chrome_inst`, {
  origin: 'chrome-extension://mock-chrome-id',
}, code, (msg) => {
  if (msg.type === 'status') chromeStatus.push(msg);
  if (msg.type === 'activity') chromeActivity.push(msg);
  if (msg.type) return;
  if (msg.action === 'move_tabs') chromeMove = msg;
  if (msg.action === 'query_tabs') {
    chromeExt.send(JSON.stringify({
      id: msg.id,
      result: [
        { id: 10, title: 'Google', url: 'https://google.com', windowId: 1 },
        { id: 11, title: 'CNN', url: 'https://cnn.com', windowId: 1 },
        ...chromeTabsExtra,
      ],
    }));
  } else if (msg.action === 'execute_script') {
    chromeExt.send(JSON.stringify({
      id: msg.id,
      result: { success: true, result: `Executed in Chrome tab ${msg.tab_id}` },
    }));
  } else {
    chromeExt.send(JSON.stringify({ id: msg.id, result: msg.action === 'ungroup_tabs' ? { ungrouped: msg.tab_ids.length } : { success: true } }));
  }
});

await sleep(100);
assert(isExtensionConnected(), 'Bridge connected with Chrome');

const firefoxExt = await connectPaired(`ws://127.0.0.1:${PORT}/?browser=firefox&name=Firefox&instance=firefox_inst`, {
  origin: 'moz-extension://mock-firefox-id',
}, code, (msg) => {
  if (msg.type) return;
  if (msg.action === 'query_tabs') {
    firefoxExt.send(JSON.stringify({
      id: msg.id,
      result: [
        { id: 20, title: 'Mozilla', url: 'https://mozilla.org', windowId: 1 },
        { id: 21, title: 'MDN', url: 'https://developer.mozilla.org', windowId: 1 },
      ],
    }));
  } else if (msg.action === 'execute_script') {
    firefoxExt.send(JSON.stringify({
      id: msg.id,
      result: { success: true, result: `Executed in Firefox tab ${msg.tab_id}` },
    }));
  } else {
    firefoxExt.send(JSON.stringify({ id: msg.id, result: msg.action === 'ungroup_tabs' ? { ungrouped: msg.tab_ids.length } : { success: true } }));
  }
});

await sleep(100);

const status = bridgeStatus();
assert(status.clients.length === 2, 'Both Chrome and Firefox are registered as active clients');

const allTabs = await callExtension('query_tabs');
assert(Array.isArray(allTabs), 'query_tabs returns array');
assert(allTabs.length === 4, 'query_tabs aggregates tabs from both browsers (2 + 2 = 4)');

const chromeTabs = allTabs.filter((t) => t.browser === 'chrome');
const firefoxTabs = allTabs.filter((t) => t.browser === 'firefox');
assert(chromeTabs.length === 2, 'Chrome tabs tagged with browser: chrome');
assert(firefoxTabs.length === 2, 'Firefox tabs tagged with browser: firefox');

const resFirefox = await callExtension('execute_script', { tab_id: 'firefox:20', script: 'return 1;' });
assert(resFirefox?.result === 'Executed in Firefox tab 20', 'Targeted call routed to Firefox tab 20 via composite ID');

const resChrome = await callExtension('activate_tab', { tab_id: 11 });
assert(resChrome?.success === true, 'Targeted call auto-routed to Chrome tab 11 via tab cache');

const chromeScript = await callExtension('execute_script', { tab_id: 'chrome:11', script: '1' });
assert(chromeScript?.result === 'Executed in Chrome tab 11', 'execute_script on a Chrome tab is routed to Chrome, which decides');

const act = chromeActivity.find((a) => a.action === 'activate_tab');
assert(act?.target === 'chrome_inst' && act?.agent === 0, 'Every routed call is announced with its target browser and agent');

const lastStatus = chromeStatus.at(-1);
assert(lastStatus?.self === 'chrome_inst' && lastStatus?.agents === 1, 'Status tells Chrome who it is and how many agents are connected');
assert(lastStatus?.browsers.map((b) => b.browser).sort().join(',') === 'chrome,firefox', 'Status lists both connected browsers');

let err = null;
try { await callExtension('execute_script', { tab_id: 999, script: '1' }); } catch (e) { err = e; }
assert(/Unknown tab id 999/.test(err?.message), 'Unknown bare id with two browsers is refused, not guessed');

await callExtension('query_tabs');
chromeTabsExtra.push({ id: 20, title: 'Dup', url: 'https://dup.example', windowId: 1 });
await callExtension('query_tabs');
err = null;
try { await callExtension('activate_tab', { tab_id: 20 }); } catch (e) { err = e; }
assert(/more than one browser/.test(err?.message), 'Bare id owned by two browsers is refused');

err = null;
try { await callExtension('group_tabs', { tab_ids: ['chrome:10', 'firefox:21'] }); } catch (e) { err = e; }
assert(/different browsers/.test(err?.message), 'Grouping tabs across browsers is refused');

err = null;
try { await callExtension('move_tabs', { tab_ids: ['chrome:10', 'firefox:21'], window_id: 1 }); } catch (e) { err = e; }
assert(/between browsers/.test(err?.message), 'Moving tabs between browsers is refused');

err = null;
try { await callExtension('move_tabs', { tab_ids: ['chrome:10'], group_id: 'firefox:5' }); } catch (e) { err = e; }
assert(/between browsers/.test(err?.message), 'Moving a tab into another browser\'s group is refused');

await callExtension('move_tabs', { tab_ids: ['chrome:10', 11], group_id: 'chrome:5' });
assert(JSON.stringify([chromeMove?.tab_ids, chromeMove?.group_id]) === '[[10,11],5]', 'move_tabs reaches the browser with plain tab and group ids');

const ug = await callExtension('ungroup_tabs', { tab_ids: ['chrome:10', 'firefox:21'] });
assert(ug?.ungrouped === 2, 'ungroup_tabs batches per browser and sums results');

firefoxExt.close();
await sleep(100);

assert(isExtensionConnected(), 'Bridge remains connected to Chrome after Firefox disconnects');
assert(bridgeStatus().clients.length === 1, 'Active clients updated to 1');

chromeExt.close();
await sleep(100);
assert(!isExtensionConnected(), 'Bridge reports disconnected when all browsers leave');

console.error(failures === 0 ? '\nMULTI-BROWSER TEST: ALL PASS' : `\nMULTI-BROWSER TEST: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
