import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  domainOf,
  safeDomainOf,
  matchesQuery,
  findDuplicates,
  domainHistogram,
  groupByDomain,
  groupByWindow,
  compact,
  getGroupPrefix,
  selectCloseTargets,
  checkExpectedCount,
  CONFIRM_COUNT_OVER,
  groupTitleNote,
} from './tabs.js';

describe('groupTitleNote', () => {
  it('says nothing for a name that fits', () => {
    assert.equal(groupTitleNote('Watch later'), undefined);
    assert.equal(groupTitleNote(undefined), undefined);
  });

  it('shows how a long name will be cut off', () => {
    const note = groupTitleNote('5 Homelab, AI tools, odds (37)');
    assert.match(note, /30 characters/);
    assert.match(note, /"5 Homelab, AI t…"/);
  });
});

describe('selectCloseTargets', () => {
  const all = [
    { id: 1, browser: 'firefox', url: 'https://a.test/', title: 'A', pinned: true },
    { id: 2, browser: 'firefox', url: 'https://a.test/', title: 'A copy' },
    { id: 3, browser: 'firefox', url: 'https://b.test/', title: 'about a.test' },
  ];

  it('requires exactly one selection mode', () => {
    assert.throws(() => selectCloseTargets(all, {}), /Provide one selection mode/);
    assert.throws(() => selectCloseTargets(all, { match: 'a', duplicates: true }), /only one selection mode/);
  });

  it('leaves pinned tabs out of match and duplicates unless asked', () => {
    const m = selectCloseTargets(all, { match: 'a.test' });
    assert.deepEqual(m.targets.map((t) => t.id), [2, 3]);
    assert.equal(m.pinnedKept, 1);
    assert.equal(selectCloseTargets(all, { match: 'a.test', include_pinned: true }).targets.length, 3);
  });

  it('closes pinned tabs named explicitly and reports missing ids', () => {
    const r = selectCloseTargets(all, { tab_ids: ['firefox:1', 99] });
    assert.deepEqual(r.targets.map((t) => t.id), [1]);
    assert.match(r.reason, /1 id\(s\) no longer exist/);
  });

  it('does not collide duplicate tab ids across browsers', () => {
    const multi = [
      { id: 10, browser: 'chrome', browserInstance: 'chrome_1', url: 'https://dup.test/', title: 'Dup 1' },
      { id: 20, browser: 'chrome', browserInstance: 'chrome_1', url: 'https://dup.test/', title: 'Dup 2' },
      { id: 20, browser: 'firefox', browserInstance: 'ff_1', url: 'https://unique.test/', title: 'Keep me' },
    ];
    assert.deepEqual(findDuplicates(multi).map((t) => `${t.browser}:${t.id}`), ['chrome:20']);
    const r = selectCloseTargets(multi, { duplicates: true });
    assert.deepEqual(r.targets.map((t) => `${t.browser}:${t.id}`), ['chrome:20']);
  });

  it('refuses ambiguous bare tab ids across browsers and accepts browserInstance prefixes', () => {
    const multi = [
      { id: 12, browser: 'chrome', browserInstance: 'chrome_a', url: 'https://a.test/', title: 'A' },
      { id: 12, browser: 'firefox', browserInstance: 'ff_b', url: 'https://b.test/', title: 'B' },
    ];
    assert.throws(() => selectCloseTargets(multi, { tab_ids: [12] }), /more than one browser/);
    const byInst = selectCloseTargets(multi, { tab_ids: ['chrome_a:12'] });
    assert.deepEqual(byInst.targets.map((t) => t.browserInstance), ['chrome_a']);

    const twoChrome = [
      { id: 12, browser: 'chrome', browserInstance: 'chrome_a', url: 'https://a.test/', title: 'A' },
      { id: 12, browser: 'chrome', browserInstance: 'chrome_b', url: 'https://b.test/', title: 'B' },
    ];
    assert.throws(() => selectCloseTargets(twoChrome, { tab_ids: ['chrome:12'] }), /ambiguous across 2 instances/);
  });
});

describe('checkExpectedCount', () => {
  it('allows small actions without a count', () => {
    assert.doesNotThrow(() => checkExpectedCount(CONFIRM_COUNT_OVER, undefined, 'close'));
  });
  it('refuses large actions without a count, naming the count to confirm', () => {
    assert.throws(() => checkExpectedCount(CONFIRM_COUNT_OVER + 1, undefined, 'close'),
      new RegExp(`expected_count: ${CONFIRM_COUNT_OVER + 1}`));
  });
  it('refuses when the selection changed since the preview', () => {
    assert.throws(() => checkExpectedCount(12, 11, 'close'), /now has 12 tabs, so nothing was done/);
    assert.doesNotThrow(() => checkExpectedCount(12, 12, 'close'));
  });
});

describe('domainOf', () => {
  it('extracts hostname from https URL', () => {
    assert.equal(domainOf({ url: 'https://www.example.com/path' }), 'www.example.com');
  });

  it('extracts hostname from http URL', () => {
    assert.equal(domainOf({ url: 'http://github.com/repo' }), 'github.com');
  });

  it('returns (local) for file:// URL', () => {
    assert.equal(domainOf({ url: 'file:///Users/me/index.html' }), '(local)');
  });

  it('returns chrome:// prefix for chrome: protocol with hostname', () => {
    assert.equal(domainOf({ url: 'chrome://extensions' }), 'chrome://extensions');
  });

  it('returns chrome:// prefix for chrome: protocol with no hostname', () => {
    assert.equal(domainOf({ url: 'chrome://newtab/' }), 'chrome://newtab');
  });

  it('handles chrome-extension:// URLs', () => {
    const result = domainOf({ url: 'chrome-extension://abcdefg/popup.html' });
    assert.equal(result, 'chrome-extension://abcdefg');
  });

  it('handles moz-extension:// URLs', () => {
    const result = domainOf({ url: 'moz-extension://1234-5678/popup.html' });
    assert.equal(result, 'moz-extension://1234-5678');
  });

  it('handles about: URLs', () => {
    const result = domainOf({ url: 'about:debugging#/runtime/this-firefox' });
    assert.equal(result, 'about://debugging');
  });

  it('throws on invalid URL', () => {
    assert.throws(() => domainOf({ url: 'not-a-url' }), Error);
  });

  it('throws on missing url', () => {
    assert.throws(() => domainOf({}), Error);
  });

  it('throws on null url', () => {
    assert.throws(() => domainOf({ url: null }), Error);
  });

  it('does not strip www from domain', () => {
    assert.equal(domainOf({ url: 'https://www.google.com/' }), 'www.google.com');
  });

  it('handles edge:// URLs and safeDomainOf survives empty or invalid URLs', () => {
    assert.equal(domainOf({ url: 'edge://extensions' }), 'edge://extensions');
    assert.equal(safeDomainOf({ url: '' }), '(no url)');
    assert.equal(safeDomainOf({ url: null }), '(no url)');
    assert.equal(safeDomainOf({ url: 'not-a-url' }), '(no url)');
    assert.equal(safeDomainOf({ url: 'about:blank' }), 'about://blank');
    assert.equal(safeDomainOf({ url: 'file:///tmp/a.pdf' }), '(local)');
  });
});

describe('matchesQuery', () => {
  it('matches substring in title (case-insensitive)', () => {
    assert.equal(matchesQuery({ title: 'GitHub Issues', url: 'https://github.com' }, 'issues'), true);
  });

  it('matches substring in url (case-insensitive)', () => {
    assert.equal(matchesQuery({ title: 'Some Page', url: 'https://EXAMPLE.COM/page' }, 'example'), true);
  });

  it('returns false when no match', () => {
    assert.equal(matchesQuery({ title: 'Hello', url: 'https://hello.com' }, 'github'), false);
  });

  it('matches empty string (always true)', () => {
    assert.equal(matchesQuery({ title: 'Anything', url: 'https://example.com' }, ''), true);
  });

  it('returns true for empty string against missing title and url', () => {
    assert.equal(matchesQuery({}, ''), true);
  });

  it('handles missing title gracefully', () => {
    assert.equal(matchesQuery({ url: 'https://example.com/test' }, 'test'), true);
    assert.equal(matchesQuery({ url: 'https://example.com' }, 'zzzz'), false);
  });

  it('handles missing url gracefully', () => {
    assert.equal(matchesQuery({ title: 'Hello World' }, 'world'), true);
    assert.equal(matchesQuery({ title: 'Hello' }, 'zzzz'), false);
  });

  it('handles null title and url', () => {
    assert.equal(matchesQuery({ title: null, url: null }, 'test'), false);
    assert.equal(matchesQuery({ title: null, url: null }, ''), true);
  });
});

describe('findDuplicates', () => {
  it('returns empty array for empty input', () => {
    assert.deepEqual(findDuplicates([]), []);
  });

  it('returns empty array when no duplicates', () => {
    const tabs = [
      { id: 1, url: 'https://a.com' },
      { id: 2, url: 'https://b.com' },
    ];
    assert.deepEqual(findDuplicates(tabs), []);
  });

  it('returns second occurrence tab object, not first', () => {
    const tabs = [
      { id: 1, url: 'https://a.com' },
      { id: 2, url: 'https://a.com' },
    ];
    assert.deepEqual(findDuplicates(tabs), [{ id: 2, url: 'https://a.com' }]);
  });

  it('returns all subsequent duplicate occurrences', () => {
    const tabs = [
      { id: 1, url: 'https://a.com' },
      { id: 2, url: 'https://a.com' },
      { id: 3, url: 'https://a.com' },
    ];
    assert.deepEqual(findDuplicates(tabs).map((t) => t.id), [2, 3]);
  });

  it('handles multiple distinct URLs with duplicates', () => {
    const tabs = [
      { id: 1, url: 'https://a.com' },
      { id: 2, url: 'https://b.com' },
      { id: 3, url: 'https://a.com' },
      { id: 4, url: 'https://b.com' },
    ];
    assert.deepEqual(findDuplicates(tabs).map((t) => t.id), [3, 4]);
  });

  it('handles single tab', () => {
    assert.deepEqual(findDuplicates([{ id: 1, url: 'https://a.com' }]), []);
  });
});

describe('domainHistogram', () => {
  it('returns empty array for empty input', () => {
    assert.deepEqual(domainHistogram([]), []);
  });

  it('returns domain counts sorted by count descending', () => {
    const tabs = [
      { url: 'https://a.com/1' },
      { url: 'https://a.com/2' },
      { url: 'https://a.com/3' },
      { url: 'https://b.com/1' },
      { url: 'https://b.com/2' },
      { url: 'https://c.com/1' },
    ];
    const hist = domainHistogram(tabs);
    assert.equal(hist[0].domain, 'a.com');
    assert.equal(hist[0].count, 3);
    assert.equal(hist[1].domain, 'b.com');
    assert.equal(hist[1].count, 2);
    assert.equal(hist[2].domain, 'c.com');
    assert.equal(hist[2].count, 1);
  });

  it('each entry has {domain, count} shape', () => {
    const tabs = [{ url: 'https://x.com/page' }];
    const [entry] = domainHistogram(tabs);
    assert.equal(typeof entry.domain, 'string');
    assert.equal(typeof entry.count, 'number');
  });

  it('respects limit parameter', () => {
    const tabs = Array.from({ length: 20 }, (_, i) => ({
      url: `https://domain${i}.com/page`,
    }));
    const hist = domainHistogram(tabs, 5);
    assert.equal(hist.length, 5);
  });

  it('default limit of 15 is applied', () => {
    const tabs = Array.from({ length: 20 }, (_, i) => ({
      url: `https://domain${i}.com/page`,
    }));
    const hist = domainHistogram(tabs);
    assert.equal(hist.length, 15);
  });

  it('single tab returns one entry', () => {
    const hist = domainHistogram([{ url: 'https://single.com' }]);
    assert.equal(hist.length, 1);
    assert.equal(hist[0].domain, 'single.com');
    assert.equal(hist[0].count, 1);
  });
});

describe('groupByDomain', () => {
  it('returns empty object for empty input', () => {
    assert.deepEqual(groupByDomain([]), {});
  });

  it('groups tabs by domain with correct structure', () => {
    const tabs = [
      { id: 1, url: 'https://a.com/1', title: 'A1' },
      { id: 2, url: 'https://a.com/2', title: 'A2' },
      { id: 3, url: 'https://b.com/1', title: 'B1' },
    ];
    const groups = groupByDomain(tabs);
    assert.ok('a.com' in groups);
    assert.ok('b.com' in groups);
    assert.equal(groups['a.com'].count, 2);
    assert.equal(groups['b.com'].count, 1);
    assert.deepEqual(groups['a.com'].tab_ids, [1, 2]);
    assert.deepEqual(groups['b.com'].tab_ids, [3]);
  });

  it('sorts domains by count descending', () => {
    const tabs = [
      { id: 1, url: 'https://rare.com/1', title: 'R' },
      { id: 2, url: 'https://common.com/1', title: 'C1' },
      { id: 3, url: 'https://common.com/2', title: 'C2' },
      { id: 4, url: 'https://common.com/3', title: 'C3' },
    ];
    const groups = groupByDomain(tabs);
    const keys = Object.keys(groups);
    assert.equal(keys[0], 'common.com');
    assert.equal(keys[1], 'rare.com');
  });

  it('sample_titles uses (untitled) for tabs with missing title', () => {
    const tabs = [
      { id: 1, url: 'https://a.com', title: undefined },
    ];
    const groups = groupByDomain(tabs);
    assert.deepEqual(groups['a.com'].sample_titles, ['(untitled)']);
  });

  it('sample_titles uses (untitled) for tabs with empty string title', () => {
    const tabs = [
      { id: 1, url: 'https://a.com', title: '' },
    ];
    const groups = groupByDomain(tabs);
    assert.deepEqual(groups['a.com'].sample_titles, ['(untitled)']);
  });

  it('sample_titles capped at 3 entries', () => {
    const tabs = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      url: 'https://a.com/' + i,
      title: `Tab ${i}`,
    }));
    const groups = groupByDomain(tabs);
    assert.equal(groups['a.com'].sample_titles.length, 3);
  });
});

describe('groupByWindow', () => {
  it('returns empty object for empty input', () => {
    assert.deepEqual(groupByWindow([]), {});
  });

  it('groups tabs by windowId', () => {
    const tabs = [
      { id: 1, windowId: 1, url: 'https://a.com' },
      { id: 2, windowId: 1, url: 'https://b.com' },
      { id: 3, windowId: 2, url: 'https://c.com' },
    ];
    const groups = groupByWindow(tabs);
    assert.equal(groups['1'].count, 2);
    assert.deepEqual(groups['1'].tab_ids, [1, 2]);
    assert.equal(groups['2'].count, 1);
    assert.deepEqual(groups['2'].tab_ids, [3]);
  });

  it('each group has {count, tab_ids} shape', () => {
    const tabs = [{ id: 5, windowId: 10, url: 'https://a.com' }];
    const groups = groupByWindow(tabs);
    const group = groups['10'];
    assert.ok('count' in group);
    assert.ok('tab_ids' in group);
    assert.equal(group.count, 1);
    assert.deepEqual(group.tab_ids, [5]);
  });

  it('handles single-window scenario', () => {
    const tabs = [
      { id: 1, windowId: 99, url: 'https://a.com' },
      { id: 2, windowId: 99, url: 'https://b.com' },
    ];
    const groups = groupByWindow(tabs);
    assert.deepEqual(Object.keys(groups), ['99']);
    assert.equal(groups['99'].count, 2);
  });
});

describe('getGroupPrefix', () => {
  const groupMap = new Map([
    [10, { id: 10, title: 'Work' }],
    [11, { id: 11, title: '' }],
  ]);

  it('returns empty string when groupId is -1', () => {
    assert.equal(getGroupPrefix({ groupId: -1 }, groupMap), '');
  });

  it('returns empty string when groupId is undefined', () => {
    assert.equal(getGroupPrefix({}, groupMap), '');
  });

  it('returns titled group prefix', () => {
    assert.equal(getGroupPrefix({ groupId: 10 }, groupMap), '[Group: Work] ');
  });

  it('falls back to Group ID when title is empty', () => {
    assert.equal(getGroupPrefix({ groupId: 11 }, groupMap), '[Group: Group 11] ');
  });

  it('returns empty string for unknown group ID', () => {
    assert.equal(getGroupPrefix({ groupId: 99 }, groupMap), '');
  });
});

describe('compact', () => {
  it('produces the correct shape for a full tab', () => {
    const tab = {
      id: 42,
      windowId: 3,
      groupId: 7,
      title: 'Hello',
      url: 'https://example.com',
      pinned: true,
      audible: true,
    };
    const c = compact(tab);
    assert.equal(c.id, 42);
    assert.equal(c.window, 3);
    assert.equal(c.group, 7);
    assert.equal(c.title, 'Hello');
    assert.equal(c.url, 'https://example.com');
    assert.equal(c.pinned, true);
    assert.equal(c.audible, true);
  });

  it('group is undefined when groupId is -1 (ungrouped Chrome sentinel)', () => {
    const tab = { id: 1, windowId: 1, groupId: -1, title: 'T', url: 'https://a.com' };
    assert.equal(compact(tab).group, undefined);
  });

  it('group is undefined when groupId is absent', () => {
    const tab = { id: 1, windowId: 1, title: 'T', url: 'https://a.com' };
    assert.equal(compact(tab).group, undefined);
  });

  it('pinned is undefined (not false) when falsy', () => {
    const tab = { id: 1, windowId: 1, title: 'T', url: 'https://a.com', pinned: false };
    assert.equal(compact(tab).pinned, undefined);
  });

  it('audible is undefined (not false) when falsy', () => {
    const tab = { id: 1, windowId: 1, title: 'T', url: 'https://a.com', audible: false };
    assert.equal(compact(tab).audible, undefined);
  });

  it('missing title becomes empty string', () => {
    const tab = { id: 1, windowId: 1, url: 'https://a.com' };
    assert.equal(compact(tab).title, '');
  });

  it('missing url becomes empty string', () => {
    const tab = { id: 1, windowId: 1, title: 'T' };
    assert.equal(compact(tab).url, '');
  });

  it('title exactly 80 chars is NOT truncated', () => {
    const title = 'x'.repeat(80);
    const tab = { id: 1, windowId: 1, title, url: 'https://a.com' };
    assert.equal(compact(tab).title, title);
  });

  it('title of 81 chars IS truncated to 77 + ellipsis', () => {
    const title = 'x'.repeat(81);
    const tab = { id: 1, windowId: 1, title, url: 'https://a.com' };
    const c = compact(tab);
    assert.equal(c.title, 'x'.repeat(77) + '…');
    assert.equal([...c.title].length, 78);
  });
});
