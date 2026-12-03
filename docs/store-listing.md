# Store listings

Text and answers to paste into the Chrome Web Store, Microsoft Edge Add-ons and Firefox Add-ons (AMO) dashboards. Upload `-chrome.zip` to Chrome and Edge, and `-firefox.zip` plus `-sources.zip` to AMO; never the `-firefox-full.zip`, which runs scripts and is for GitHub releases only. Submit only after the same version of `2manytabs-mcp-host` is on npm, because reviewers install it.

## Shared

- **Name:** 2ManyTabs MCP
- **Summary** (from the manifest, 132 characters at most): Expose your browser tabs to AI via MCP: sort 1000 tabs with Claude.
- **Homepage:** https://github.com/jamubc/2ManyTabs-MCP
- **Support:** https://github.com/jamubc/2ManyTabs-MCP/issues
- **Privacy policy:** https://github.com/jamubc/2ManyTabs-MCP/blob/main/PRIVACY.md
- **Category:** Chrome: Productivity (Tools). Edge: Productivity. AMO: Tabs.
- **Icons:** Chrome store icon `store/chrome-icon-128.png`; Edge logo `store/edge-logo-300.png`; AMO uses the manifest icons. All are made from `branding/icon.svg` by `branding/generate-icons.sh`.
- **Screenshots:** 1280x800, at least one: the popup connected, a tab clean-up in an AI client, the "Run this script?" window (Chrome and Edge only).

## Description (Chrome)

```
2ManyTabs MCP lets your AI agent (Claude, Cursor, or any MCP client) see and tidy your browser tabs. Say "I have too many tabs" and it sorts them into clusters by site, saves a record first, closes only what you confirm, and keeps the few real to-dos.

What your agent can do
- List, search and count your tabs across windows
- Group tabs into native tab groups, close duplicates and stale tabs, and reopen them from a saved record
- Read a page's text, once you turn on Read pages
- Run a script in a page, once you turn on Run scripts and approve that exact script (Chrome 135 or newer)

How it works
The extension talks only to the 2ManyTabs MCP server running on your own computer, paired with a code only you have. There are no servers, accounts or analytics: your tabs go to the AI app you connected and nowhere else. Reading pages and running scripts are off until you turn them on, and each script runs only after you approve it, once or always for that site.

Setup
1. Add the server to your MCP client: npx -y 2manytabs-mcp-host@4.0.0
2. Run npx -y 2manytabs-mcp-host@4.0.0 pair and paste the code into the extension popup.

Open source (MIT): https://github.com/jamubc/2ManyTabs-MCP
```

## Description (Edge)

Edge rejects listings that name other browsers, so this one doesn't.

```
2ManyTabs MCP lets your AI agent (Claude, Cursor, or any MCP client) see and tidy your browser tabs. Say "I have too many tabs" and it sorts them into clusters by site, saves a record first, closes only what you confirm, and keeps the few real to-dos.

What your agent can do
- List, search and count your tabs across windows
- Group tabs into native tab groups, close duplicates and stale tabs, and reopen them from a saved record
- Read a page's text, once you turn on Read pages
- Run a script in a page, once you turn on Run scripts and approve that exact script

How it works
The extension talks only to the 2ManyTabs MCP server running on your own computer, paired with a code only you have. There are no servers, accounts or analytics: your tabs go to the AI app you connected and nowhere else. Reading pages and running scripts are off until you turn them on, and each script runs only after you approve it, once or always for that site.

Setup
1. Add the server to your MCP client: npx -y 2manytabs-mcp-host@4.0.0
2. Run npx -y 2manytabs-mcp-host@4.0.0 pair and paste the code into the extension popup.

Open source (MIT): https://github.com/jamubc/2ManyTabs-MCP
```

## Description (Firefox)

The store build can't run scripts, so this one leaves them out.

```
2ManyTabs MCP lets your AI agent (Claude, Cursor, or any MCP client) see and tidy your browser tabs. Say "I have too many tabs" and it sorts them into clusters by site, saves a record first, closes only what you confirm, and keeps the few real to-dos.

What your agent can do
- List, search and count your tabs across windows
- Group tabs into native tab groups, close duplicates and stale tabs, and reopen them from a saved record
- Read a page's text, once you turn on Read pages

How it works
The extension talks only to the 2ManyTabs MCP server running on your own computer, paired with a code only you have. There are no servers, accounts or analytics: your tabs go to the AI app you connected and nowhere else. Firefox asks before the extension shares browsing activity, and again before Read pages shares page text.

Setup
1. Add the server to your MCP client: npx -y 2manytabs-mcp-host@4.0.0
2. Run npx -y 2manytabs-mcp-host@4.0.0 pair and paste the code into the extension popup.

Open source (MIT): https://github.com/jamubc/2ManyTabs-MCP
```

## Chrome and Edge: privacy answers

**Single purpose:**
```
Lets the user's own AI agent, through an MCP server running on the user's computer, see and manage their browser tabs: list, group, close and reopen tabs, and, when the user turns it on, read a page or run a script the user approves.
```

**Permission justifications:**

| Permission | Justification |
|---|---|
| `tabs` | Reads tab titles and addresses so the user's AI agent can list, sort, group and close the user's tabs. |
| `tabGroups` | Creates and renames native tab groups when the user asks the agent to group tabs. |
| `storage` | Keeps the extension's settings, the pairing code and the connection status in local extension storage. |
| `alarms` | Reconnects to the local MCP server every 30 seconds when it starts after the browser. |
| Host `http://127.0.0.1/*` | Connects to the 2ManyTabs MCP server on 127.0.0.1:9876 on the user's own computer. The extension contacts nothing else. |
| Optional `scripting` and `*://*/*` | "Read pages": reads the visible text of a tab the agent asks about. Requested only when the user turns on Read pages in the popup, and removed when they turn it off. |
| Optional `userScripts` | "Run scripts": runs a script the user has approved in a confirmation window that shows the code and the tab, through the User Scripts API. Requested only when the user turns on Run scripts. |

**Remote code:** Yes.
```
Only through the User Scripts API, and only for scripts the user approves. When the user turns on Run scripts (an optional userScripts permission, plus the browser's own Allow User Scripts switch), their local AI agent can ask to run a script in a tab. The extension first opens a window showing the exact code and the tab, and runs it with userScripts.execute only if the user chooses Run once or Always run on this site. The extension never downloads code, and its own package has no eval or new Function.
```

**Data usage:** collects **Web history** (tab addresses and titles) and **Website content** (page text, only with Read pages). Nothing else. Tick all three certifications: not sold to third parties, not used or transferred for purposes unrelated to the single purpose, not used to determine creditworthiness.

**Test instructions:**
```
The extension needs its local server (Node.js 20 or newer):
1. In a terminal run: npx -y 2manytabs-mcp-host@4.0.0 pair
   Copy the printed code, open the extension popup, paste it into Pairing code and choose Save.
2. Start the server with a tool UI: npx -y @modelcontextprotocol/inspector npx -y 2manytabs-mcp-host@4.0.0
   In the Inspector, choose Connect, then Tools. The popup now shows Connected.
3. Call list_tabs or cluster_tabs to see your tabs; group_tabs and close_tabs (with dry_run) act on them.
4. Turn on Read pages in the popup and call get_tab_text with a tab id from list_tabs.
5. Turn on Run scripts in the popup, then Allow User Scripts on the extension's details page (the popup links to it). Call execute_script with a tab id and script document.title: a window shows the script, and it runs only after you choose Run once.
```

## Firefox (AMO): reviewer notes

**Data collection:** the manifest declares `browsingActivity` as required (tab addresses and titles go to the local server) and `websiteContent` as optional, requested with the "Read pages" switch.

**Notes for reviewers:**
```
This extension is a bridge between the user's own AI agent and their tabs. It connects only to the 2ManyTabs MCP server on ws://127.0.0.1:9876 on the user's computer, paired with a code only the user has, and makes no other network requests. This store build does not run scripts.

Source: the attached sources zip. Build with: npm ci && npm run build-for-amo (output in .output/firefox-mv2/). Steps and requirements are in its README.md.

To test (Node.js 20 or newer):
1. Run: npx -y 2manytabs-mcp-host@4.0.0 pair
   Paste the printed code into the extension popup (Pairing code, Save).
2. Run: npx -y @modelcontextprotocol/inspector npx -y 2manytabs-mcp-host@4.0.0
   In the Inspector choose Connect, then Tools. The popup shows Connected.
3. Call list_tabs, cluster_tabs, group_tabs or close_tabs (dry_run: true).
4. Turn on Read pages in the popup and call get_tab_text with a tab id from list_tabs.
```
