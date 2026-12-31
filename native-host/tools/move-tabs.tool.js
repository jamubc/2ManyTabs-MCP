import { z } from 'zod';
import { callExtension } from '../bridge.js';

export const moveTabsTool = {
  name: 'move_tabs',
  title: 'Move Tabs',
  description:
    'Move open tabs to another window of the same browser, or into a tab group that is in ' +
    'another window, without reloading them. Give exactly one target: window_id (from ' +
    'list_tabs with group_by "window") or group_id (from list_tab_groups). Tabs moved to a ' +
    'window leave the group they were in. A window whose tabs all move away closes. Pinned ' +
    'tabs are refused. This rearranges windows the user may be looking at, so say which tabs ' +
    'go where before you move them. To group tabs without changing their window, use group_tabs.',
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  },
  inputSchema: {
    tab_ids: z.array(z.union([z.number().int(), z.string()])).min(1)
      .describe('Tab IDs to move (numbers or composite like "chrome:12"). All must be in the same browser.'),
    window_id: z.number().int().optional()
      .describe('Move the tabs to the end of this window. Use this or group_id, not both.'),
    group_id: z.union([z.number().int(), z.string()]).optional()
      .describe('Move the tabs into this existing group (number or composite like "chrome:5"), in the window it is in.'),
    browser: z.string().optional()
      .describe('Optional browser hint ("chrome", "firefox") if ids are numeric.'),
  },

  execute: async ({ tab_ids, window_id, group_id, browser }) => {
    const res = await callExtension('move_tabs', { tab_ids, window_id, group_id, browser });
    const closed = res.windowsClosed ? ` ${res.windowsClosed} empty window(s) closed.` : '';
    const skipped = res.skipped ? ` Skipped ${res.skipped} already there or no longer open.` : '';
    return JSON.stringify({
      message: `Moved ${res.moved} tab(s) to window ${res.windowId}.${closed}${skipped}`,
      ...res,
    }, null, 2);
  },
};
