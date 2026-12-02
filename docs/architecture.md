# Architecture

```
AI client ◄──stdio──► MCP host ──WebSocket :9876──► browser extension (Chrome / Firefox)
                         ▲
        other hosts ─────┘  (followers, via ws://127.0.0.1:9876/peer)
```

- One extension source tree (`extension/`, built with [WXT](https://wxt.dev)) produces a Chrome MV3 build and a Firefox MV2 build.
- The extension proxies a fixed set of `browser.tabs`, `browser.tabGroups` and `browser.scripting` operations in `extension/lib/tab-ops.js`. Selection, filtering and reshaping live in the host.
- A tool that only filters or reshapes data from an existing browser operation needs no extension change. A new browser operation needs a new `case` in `dispatch()` in `extension/entrypoints/background.js`, possibly a manifest permission in `extension/wxt.config.ts`, and a rebuild and reload.
- Several AI clients can share one browser. Each client starts its own host. One host binds port 9876 and becomes the owner. The rest connect to it as followers and proxy their calls. If the owner exits, followers race to bind the port and one takes over.
- Several browsers and several profiles can connect at once. Each connection is a client with its own instance id. `list_tabs` merges their tabs and tags each with its browser.
- A bare tab id is routed to the one browser that owns it. If more than one browser reports the same id, or none does while several are connected, the host refuses the call and asks for `browser:id`. Tab groups cannot span browsers.
- The extension reconnects through `browser.alarms` every 30 seconds, because Chrome MV3 service workers go idle.
- `native-host/` is browser-agnostic and shared by both builds.

## Security

- The host binds to `127.0.0.1` only.
- Extension connections must carry a `chrome-extension://` or `moz-extension://` origin. Other origins are closed with code `4003`.
- Follower connections to `/peer` must carry no `Origin` header, which keeps web pages out.
- Every connection is paired. Hosts share a random code in an owner-only file in the app-data folder (`lib/auth.js`); the user pastes it into the extension popup once. On connect the host sends a `challenge` nonce, the client answers with `auth` (its own nonce and an HMAC-SHA256 of the host's nonce), and the host replies `welcome` with an HMAC of the client's nonce. A wrong or missing client proof closes the socket with `4001`; a wrong host proof, closed by the client, with `4002`. A follower also closes with `4002` when the owner has not proved the code within 5 seconds, as a host from before pairing never does, and its tool calls then say the two hosts could not pair. Nothing else is sent or obeyed until both sides have proved the code, so another local program can neither call the browser nor pose as the host when the port is free. The `challenge` and `auth` messages also carry the bridge `protocol` (`PROTOCOL` in `lib/auth.js` and `extension/lib/pairing.js`, kept equal); the host closes a paired client on another protocol with `4004`, and its tool errors and the extension popup then say whether the host or the extension needs updating. Raise `PROTOCOL` only for a change an older peer can't handle; the handshake itself stays the same in every protocol.
- Nothing leaves the machine.
- `scripting` and `*://*/*` are optional permissions, granted only through the popup's "Read pages" switch. Without them `get_tab_text` and `execute_script` are refused in the extension.
- `execute_script` also needs "Run scripts", a popup switch stored in extension storage (`runScripts`), which hosts cannot write. Removing the permissions turns it off and forgets always-allowed sites.
- Every script waits for the user: `extension/lib/approval.js` opens `approve.html` showing the code and tab, and runs it only on "Run once" or "Always run on <site>" (sites kept in `scriptSites`). Only that page's messages count as answers; no answer within 2 minutes, or a closed window, means no. The host gives `execute_script` 130 s instead of 10 s to allow for this.
- How a script runs is fixed at build time (`SCRIPT_ENGINE` in `extension/lib/permissions.js`). Chrome uses `userScripts.execute` with the script as its own source, so the Chrome build has no `eval` or `new Function`; it needs the optional `userScripts` permission and the browser's "Allow User Scripts" switch. The Firefox store build has no script runner, as Mozilla's add-on policy forbids remote code outside user-script managers. The full Firefox build (`npm run build:firefox-full`, `--mode full`) keeps the `new Function` runner for GitHub releases.
