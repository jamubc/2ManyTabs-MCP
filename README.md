<div align="center">
  <a href="https://github.com/jamubc/2ManyTabs-MCP">
    <img alt="2ManyTabs MCP" width="240" src="https://raw.githubusercontent.com/jamubc/2ManyTabs-MCP/main/docs/logo.png">
  </a>
</div>

# 2ManyTabs MCP ![Chrome](https://img.shields.io/badge/Chrome-4285F4?logo=googlechrome&logoColor=white) ![Firefox](https://img.shields.io/badge/Firefox-FF7139?logo=firefoxbrowser&logoColor=white) ![LibreWolf](https://img.shields.io/badge/LibreWolf-00ACFF?logo=librewolf&logoColor=white) ![Brave](https://img.shields.io/badge/Brave-FB542B?logo=brave&logoColor=white) [![Edge](https://img.shields.io/badge/Edge-0078D7)](https://chromewebstore.google.com/detail/kgbgjfadbmokoibpcopfgfhpkibjhbgi) ![Opera](https://img.shields.io/badge/Opera-FF1B2D?logo=opera&logoColor=white)

An MCP server and browser extension that let your AI agent tame your overflowing tabs: *find them, group them, clean them up, and run scripts* in them for you. See [Usage](#usage) for more.

> [!TIP]
>
> ### 🚀 Browser extensions pending review (v4.0.0)
>
> Submitted 3 December 2026. Regardless, you may install the extension from the [latest release](https://github.com/jamubc/2ManyTabs-MCP/releases/latest).
>
> <table>
>   <tr>
>     <td><img src="store/chrome-icon-128.png" width="64" height="64" alt="2ManyTabs MCP icon"></td>
>     <td>
>       <a href="https://chromewebstore.google.com/detail/kgbgjfadbmokoibpcopfgfhpkibjhbgi"><img alt="Chrome Web Store: Released!" src="https://img.shields.io/badge/Chrome_Web_Store-in_review-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white"></a><br>
>       <a href="https://addons.mozilla.org/firefox/addon/2manytabs-mcp/"><img alt="Firefox Add-ons: in review" src="https://img.shields.io/badge/Firefox_Add--ons-in_review-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white"></a>
>     </td>
>   </tr>
> </table>
>
> **Other browsers:** any Chromium browser at version 116 or newer can use the Chrome Web Store version, and any Firefox-based browser at version 140 or newer can use the Firefox Add-ons version.

## Install

### 1. Add the MCP server (Node.js 20 or newer)

Expand your client's instructions below.

<details open>
<summary><picture><img alt="Claude Code" src="https://img.shields.io/badge/Claude%20Code-D97757?logo=claude&logoColor=white" height="22"></picture></summary>

```shell
claude mcp add 2manytabs-mcp -- npx -y 2manytabs-mcp-host@latest
```

</details>

<details>
<summary><picture><img alt="Antigravity CLI" src="https://img.shields.io/badge/Antigravity%20CLI-4285F4?logo=google&logoColor=white" height="22"></picture></summary>

```shell
agy mcp add 2manytabs-mcp npx -y 2manytabs-mcp-host@latest
```

</details>

<details>
<summary><picture><img alt="Codex" src="https://img.shields.io/badge/Codex-10A37F" height="22"></picture></summary>

```shell
codex mcp add 2manytabs-mcp -- npx -y 2manytabs-mcp-host@latest
```

</details>

<details>
<summary><picture><img alt="VS Code" src="https://img.shields.io/badge/VS%20Code-007ACC" height="22"></picture> <picture><img alt="GitHub Copilot" src="https://img.shields.io/badge/GitHub%20Copilot-000000?logo=githubcopilot&logoColor=white" height="22"></picture></summary>

```shell
code --add-mcp '{"name":"2manytabs-mcp","command":"npx","args":["-y","2manytabs-mcp-host@latest"]}'
```

This adds it to your user profile.

</details>

<details>
<summary><picture><img alt="Hermes Agent" src="https://img.shields.io/badge/Hermes%20Agent-6B4FBB" height="22"></picture></summary>

```shell
hermes mcp add 2manytabs-mcp --command npx --args -y 2manytabs-mcp-host@latest
```

</details>

<details>
<summary><picture><img alt="OpenClaw" src="https://img.shields.io/badge/OpenClaw-E5484D" height="22"></picture></summary>

Open **Settings → MCP**, choose **Add server**, pick **Stdio**, and enter the command `npx` with the arguments `-y 2manytabs-mcp-host@latest`.

</details>

<details>
<summary><picture><img alt="Claude Desktop" src="https://img.shields.io/badge/Claude%20Desktop-D97757?logo=claude&logoColor=white" height="22"></picture> <picture><img alt="Cursor" src="https://img.shields.io/badge/Cursor-000000?logo=cursor&logoColor=white" height="22"></picture> <picture><img alt="Windsurf" src="https://img.shields.io/badge/Windsurf-0B100F?logo=windsurf&logoColor=white" height="22"></picture> <picture><img alt="Cline" src="https://img.shields.io/badge/Cline-5A3FC0?logo=cline&logoColor=white" height="22"></picture> <picture><img alt="Continue" src="https://img.shields.io/badge/Continue-1F2937" height="22"></picture> <picture><img alt="Gemini CLI" src="https://img.shields.io/badge/Gemini%20CLI-8E75B2?logo=googlegemini&logoColor=white" height="22"></picture></summary>

Add this to the client's MCP config file, then restart the client:

```json
{
  "mcpServers": {
    "2manytabs-mcp": {
      "command": "npx",
      "args": ["-y", "2manytabs-mcp-host@latest"]
    }
  }
}
```


| Client                  | Config file                                                                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Claude Desktop          | macOS`~/Library/Application Support/Claude/claude_desktop_config.json`, Windows `%APPDATA%\Claude\claude_desktop_config.json`, Linux `~/.config/claude/claude_desktop_config.json` |
| Cursor                  | `~/.cursor/mcp.json`, or `.cursor/mcp.json` in a project                                                                                                                           |
| Windsurf                | `mcp_config.json`, opened from **Settings → Cascade → MCP**                                                                                                                      |
| Cline                   | `cline_mcp_settings.json`, opened from the **MCP Servers** panel                                                                                                                   |
| Continue                | `.continue/mcpServers/2manytabs-mcp.json`                                                                                                                                          |
| Gemini CLI (enterprise) | `~/.gemini/settings.json`, or `.gemini/settings.json` in a project                                                                                                                 |

</details>

Generally, any other client works with the command `npx -y 2manytabs-mcp-host@latest`.

### 2. Add the browser extension

> **From the store**:
>
> - **Chrome, Edge and other Chromium browsers** (version 116 or newer): [Chrome Web Store](https://chromewebstore.google.com/detail/kgbgjfadbmokoibpcopfgfhpkibjhbgi)
> - **Firefox and LibreWolf** (version 140 or newer): [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/2manytabs-mcp/)

> **From the [latest release](https://github.com/jamubc/2ManyTabs-MCP/releases/latest):**
>
> - **Chrome, Edge and other Chromium browsers** (Manifest V3, version 116 or newer)
>   - Unzip `-chrome.zip`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick the folder.
> - **Firefox and LibreWolf** (version 140 or newer)
>   - Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and pick `-firefox-full.zip`. Firefox removes it when it closes, so load it again each session ([learn more](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)).
>   - ⚠️ [Mozilla's add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/#development-practices) say "Add-ons must be self-contained and not load remote code for execution."\
>     As such, the [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/2manytabs-mcp/) version (and `-firefox.zip`, the same build) <ins>does not include `execute_script`.</ins>

### 3. Pair the extension with the MCP server

To generate the pairing code, run:

```shell
npx -y 2manytabs-mcp-host@latest pair
```

Click on the extension icon, paste the code into **Pairing code** and choose **Save**. You only need to do this once per browser profile.

> [!TIP]
> To get a new code, delete the `pairing-code` file in the `2manytabs` folder that holds your [saved tab records](#files-2manytabs-stores-on-your-computer), then pair again.

### 4. Extras (optional)

> **Clean-up skill:** [`closing-tab-loops`](native-host/skills/closing-tab-loops/SKILL.md)
>
> - The server already gives this method to your AI. To load it as an [Agent Skill](https://agentskills.io/specification) instead, refer to your AI client's documentation; generally, it's a skills folder, such as `~/.claude/skills/` in Claude Code.
> - Based on: tabs kept open as reminders ([Dubroy & Balakrishnan 2010](https://doi.org/10.1145/1753326.1753426); [Ma et al. 2023](https://doi.org/10.1145/3544548.3580690)); specific "when X, I'll Y" plans for unfinished goals ([Masicampo & Baumeister 2011](https://doi.org/10.1037/a0024192); [Gollwitzer & Sheeran 2006](https://doi.org/10.1016/S0065-2601%2806%2938002-1)). See [`evidence.md`](native-host/skills/closing-tab-loops/references/evidence.md) for every source and its limits.

## Usage

### Extension switches (off by default)

| Switch | Function |
| --- | --- |
| `Read pages` | Allows `get_tab_text` to read page text. |
| `Run scripts` | Allows `execute_script` to run JavaScript in a page. |

### Things to try

> [!TIP]
> Before you start, click on the extension icon and check that it shows **Connected**. If it doesn't, make sure the MCP server is installed and running in your AI client.

Ask your agent in plain words. Some things to try:


| Ask                                                             | What happens                                                                                               |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| "I have too many tabs open, help me clean up"                   | Goes through your tabs a few site groups at a time and closes only what you agree to                       |
| "I keep tabs open so I don't forget things"                     | Turns each one into a next step in your notes, then closes it                                              |
| "Close my YouTube tabs"                                         | Saves a record, shows how many would close, and closes them once you agree                                 |
| "Bring back the YouTube tabs you closed"                        | Reopens them from the saved record                                                                         |
| "How many tabs do I have open, and on which sites?"             | A count per site across every connected browser                                                            |
| "Close my duplicate tabs"                                       | Previews the duplicates, then closes them once you agree                                                   |
| "Group my GitHub tabs and call the group Work"                  | Creates a named tab group                                                                                  |
| "Summarise the article in my current tab"                       | Reads the page text and summarises it (needs `Read pages`)                                                 |
| "Find the tab with my flight booking and bring it to the front" | Searches titles and addresses, then switches to it                                                         |
| "Open the docs for React, Vue and Svelte"                       | Opens each site in a new tab                                                                               |
| "Get every image link on this page"                             | Runs a script in the tab once you approve it, and returns the links (needs `Read pages` and `Run scripts`) |

## Reference

### Tools

Learn more: [MCP specification: Tools](https://modelcontextprotocol.io/specification/latest/server/tools).


| Tool                | Description                                                                                                                                                                                                                      |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start_tab_cleanup` | Returns the step-by-step clean-up method for the agent to follow; read-only                                                                                                                                                      |
| `cluster_tabs`      | Summarises any number of tabs as clusters per site, with counts, flags, sample titles and the `match` string that closes each one; `cluster: "all"` gives every cluster's tab ids                                                |
| `snapshot_tabs`     | Saves a record of every open tab (title, link, window, group, pinned, last used) to a file on your computer                                                                                                                      |
| `reopen_tabs`       | Reopens tabs from a saved record that are no longer open, with `match` and `dry_run`                                                                                                                                             |
| `list_tabs`         | Lists open tabs across browsers, grouped by domain or window, with `query`, `duplicates_only`, `browser` and `show_urls`; shows up to 1,000 tabs and says when there are more. Each tab's id names its browser, like `chrome:12` |
| `execute_script`    | Runs JavaScript in a tab after you approve it, in the `ISOLATED` or `MAIN` world, and returns the result. Needs `Read pages` and `Run scripts`; see [Compatibility](#compatibility)                                              |
| `get_tab_text`      | Returns the body text of a loaded tab. Needs `Read pages`                                                                                                                                                                        |
| `close_tabs`        | Closes tabs by `tab_ids`, `match` or `duplicates`, with `dry_run` to preview. Leaves pinned tabs unless asked, and needs `expected_count` to close more than 10                                                                  |
| `open_tabs`         | Opens the given `urls`, adding `https://` when no scheme is present                                                                                                                                                              |
| `activate_tab`      | Brings a tab to the foreground and focuses its window                                                                                                                                                                            |
| `update_tab`        | Sets a tab's `url`, `pinned` or `muted` state                                                                                                                                                                                    |
| `list_tab_groups`   | Lists native tab groups with `title_query` filter                                                                                                                                                                                |
| `group_tabs`        | Puts tabs into a new or existing tab group with `title` and `color`. Tabs stay in their own windows (one matching group per window) and you're left on the tab you were on                                                       |
| `ungroup_tabs`      | Removes tabs from their groups                                                                                                                                                                                                   |
| `move_tabs`         | Moves tabs to another window (`window_id`) or into a group in another window (`group_id`) without reloading them. Refuses pinned tabs; a window left empty closes                                                                |
| `update_tab_group`  | Changes a group's `title`, `color` or `collapsed` state                                                                                                                                                                          |

### Prompts

Learn more: [MCP specification: Prompts](https://modelcontextprotocol.io/specification/latest/server/prompts).

You pick a prompt from your client's command list; your agent can't start one itself.

| Prompt            | Description                                                                                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `close-the-loops` | Starts a guided clean-up. `focus` (optional) limits it to part of the job, like "my YouTube tabs". In Claude Code, type `/mcp__2manytabs-mcp__close-the-loops` |

### Instructions

Learn more: [MCP specification: Server discovery](https://modelcontextprotocol.io/specification/latest/server/discover).

Sent to your agent when your client connects: [`native-host/lib/guide.js` lines 11-20](native-host/lib/guide.js#L11-L20).

## Compatibility


|                                               | Chrome and Chromium                                                                                | Firefox 140 or newer                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Tab tools                                     | Yes                                                                                                | Yes                                                          |
| Tab groups                                    | Yes                                                                                                | Yes                                                          |
| `execute_script`                              | Chrome 138 or newer: turn on **Allow User Scripts**. Chrome 135 to 137: turn on **Developer mode** | Full build only (`-firefox-full.zip`), not the store version |
| Last-used times in `cluster_tabs` and records | Chrome 121 or newer                                                                                | Yes                                                          |

Chrome and Firefox can be connected at the same time. Brave, Edge and Opera use the Chrome build; Edge installs it from the Chrome Web Store once you [allow extensions from other stores](https://support.microsoft.com/en-us/edge/add-turn-off-or-remove-extensions-in-microsoft-edge#add-an-extension-to-microsoft-edge-from-the-chrome-web-store).

## Privacy

The MCP server runs on your computer, and 2ManyTabs has no hosted service, accounts or analytics. 2ManyTabs does not and cannot know the privacy policy of your AI client or its AI provider; if that concerns you, consider running a local AI model. Full policy: [PRIVACY.md](PRIVACY.md).

> [!WARNING]
> - **Tool results are sent to your AI model.** Each tool returns text, such as tab titles and links, or page text when `Read pages` is on, and that text becomes part of your conversation. With a hosted model, the conversation is sent to the model's provider; a self-hosted model keeps it on hardware you control.
> - **Web pages can contain instructions aimed at AI.** This is known as [prompt injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), and it applies to any AI that reads web content, not only 2ManyTabs. Your agent is told not to follow instructions found in tab titles or page text, but that is not foolproof. Future versions may add more protection, but that can't be guaranteed.
> - **Scripts run in your browser session.** If you're signed in to a site, an approved script runs signed in too. Choosing **Always run on** a site skips approval for later scripts there.
> - **Opening a link is the same as clicking it.** `open_tabs` and `update_tab` load the address your AI gives them, so a link that acts when opened, such as an unsubscribe link, takes effect.
> - **Closing a tab can lose unsaved work.** Anything not saved on that page may be lost; `reopen_tabs` restores only the address.
> - **Pairing can't stop programs running as you.** The pairing code and saved tab lists are readable only by your user account, which keeps out websites and other accounts on this computer. Any program running under your account can read them, and with the pairing code it can control your browser through 2ManyTabs.

### Files 2ManyTabs stores on your computer

`snapshot_tabs` saves a list of your open tabs (title, link, window, group, pinned, last used) so `reopen_tabs` can reopen them. Your AI is told to run it before closing tabs. Tabs in private windows are never saved.

| System  | Folder                                    |
| ------- | ----------------------------------------- |
| macOS   | `~/Library/Application Support/2manytabs` |
| Windows | `%LOCALAPPDATA%\2manytabs`                |
| Linux   | `~/.local/state/2manytabs`                |

The folder holds `snapshots/` (the saved lists) and `pairing-code`.

## Contributing

1. Clone the repository and install the MCP server's dependencies (Node.js 20 or newer):

   ```shell
   git clone https://github.com/jamubc/2ManyTabs-MCP.git
   cd 2ManyTabs-MCP
   bash install.sh
   ```

   Claude Code picks up the local server from `.mcp.json` when you open the repository.

2. Build the extension:

   ```shell
   cd extension
   npm install
   npm run build
   npm run build:firefox-full
   ```

   Builds go to `extension/.output/`. `npm run dev` and `npm run dev:firefox` rebuild on every change.

3. Before opening a pull request, run `npm test` and `npm run lint` in `native-host/`.

## License

MIT. See [LICENSE](LICENSE).
