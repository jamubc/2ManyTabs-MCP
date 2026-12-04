# Privacy Policy

Effective 3 December 2026. Applies to the 2ManyTabs MCP browser extension and the `2manytabs-mcp-host` server.

## The short version

2ManyTabs MCP has no hosted service, accounts, analytics or ads. The extension sends your tab information only to the 2ManyTabs MCP server running on your own computer, and only when the AI app you connected asks for it. The developer never receives any of it.

## What the extension reads

- **Tabs:** each tab's address, title, window, tab group, whether it is pinned, playing sound or loading, whether it is in a private window, and when you last used it.
- **Page text, only if you turn on "Read pages":** the visible text of a tab, when your AI app asks for it. This needs a permission you grant from the extension popup, and you can take it back at any time.
- **Running scripts, only in builds that offer it and only if you turn it on:** a script your AI app asks to run in a tab (only after you approve it), and the value it returns.

## Where it goes

1. The extension sends this information to the 2ManyTabs MCP server on your computer, over a local connection to `127.0.0.1`. It talks to nothing else. The two are paired with a code only you have, so other programs on your computer can't connect in their place.
2. The server passes what your AI app asked for to that app: Claude, Cursor or whichever MCP client you set up. What the app does with it, including sending it to its AI provider, is covered by that app's own privacy policy.

## What is stored

- **In the browser:** the extension keeps its settings, the pairing code, any sites where you chose to always allow scripts, and the current connection status in its own extension storage.
- **On your computer:** when your AI app calls `snapshot_tabs` (to reopen tabs later), the server writes each tab's address, title, window, tab group, whether it is pinned and when it was last used to a file in your user's app-data folder that only your account can read. Tabs in private windows are never written. The pairing code is kept next to those records. Delete the files to remove them.

Nothing is sold, shared with anyone else or used for advertising, and nothing is sent to the developer.

## Your choices

- Turn the extension off from its popup at any time; it then sends nothing.
- "Read pages" and script running are off until you turn them on, and you can turn them off again.
- The extension sees tabs in private windows only if you allow it to run there in your browser's settings.

## Contact

Questions and requests: open an issue at https://github.com/jamubc/2ManyTabs-MCP/issues. Report security problems privately through https://github.com/jamubc/2ManyTabs-MCP/security/advisories/new.

Changes to this policy are recorded in the repository's history, with a new effective date at the top.
