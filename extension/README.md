# Building the 2ManyTabs MCP extension

This folder is the extension's full source. The Firefox package is built from it with [WXT](https://wxt.dev) (Vite), which bundles and minifies the code.

## Requirements

- Any OS that runs Node.js; tested on macOS 27 and Ubuntu 24.04.
- Node.js 20.12 or newer (tested with 24 and 26) and the npm that ships with it.

## Build the Firefox package

```shell
npm ci
npm run build-for-amo
```

The extension is written to `.output/firefox-mv2/`, and matches the files in the submitted package. `npm run build` builds the Chrome package into `.output/chrome-mv3/` instead.

`lib/tab-ops.js`'s `executeScript` and `entrypoints/approve/` are used only by `--mode full` (the self-hosted GitHub release build); `npm run build-for-amo` excludes `entrypoints/approve/` and tree-shakes `executeScript` completely out of `.output/firefox-mv2/`.

The extension talks only to the 2manytabs-mcp-host server on `ws://127.0.0.1:9876`. Its source is in `native-host/` of https://github.com/jamubc/2ManyTabs-MCP.
