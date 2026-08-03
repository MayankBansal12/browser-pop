# BrowserPop extension

BrowserPop is a local-first Manifest V3 extension for Chrome, Edge, and Firefox. Its blocking configuration and messages remain in extension-local storage.

Focus sessions can include an optional task. While a session is active, BrowserPop keeps the task and countdown visible in a compact dock on regular web pages and repeats the same context when a distracting site is blocked.

## Build

From the monorepo root:

```bash
pnpm install
pnpm --filter extension build
```

This creates two unpacked builds:

- `apps/extension/dist/chromium` for Chrome and Edge
- `apps/extension/dist/firefox` for Firefox

The source manifests are `manifest.chromium.json` and `manifest.firefox.json`. Each distribution contains the appropriate source manifest as `manifest.json`.

## Load in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose `apps/extension/dist/chromium`.
5. Pin BrowserPop from the extensions menu.

## Load in Edge

1. Open `edge://extensions`.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose `apps/extension/dist/chromium`.
5. Pin BrowserPop from the extensions menu.

## Load in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on…**.
3. Choose `apps/extension/dist/firefox/manifest.json`.
4. Pin BrowserPop from the extensions menu if it is not visible.

Firefox removes temporary add-ons when the browser closes, so repeat these steps after restarting Firefox during development.

## Suggested smoke test

1. Open BrowserPop and add `example.com`.
2. Visit `https://example.com` and confirm the BrowserPop blocked page appears.
3. Confirm a subdomain is blocked by adding a domain you can test with a known subdomain.
4. Disable that site and confirm it opens normally.
5. Re-enable it and turn BrowserPop off globally; confirm it opens normally again.
6. Start a one-minute custom focus session and confirm blocking turns on even when recurring focus hours are outside their active range.
7. Enable a recurring schedule that includes the current weekday and time, then confirm blocking is active.
8. Set an overnight range such as `22:00–06:00` and verify both sides of midnight when practical.
9. Edit a starter message, add a custom message, disable the other messages, and confirm the enabled text appears on the blocked page.
10. Select **Close tab** and **Go back** from the blocked page to confirm neither action bypasses the block.

## Quality checks

```bash
pnpm --filter extension test
pnpm --filter extension check-types
pnpm --filter extension build
pnpm --filter extension validate
```
