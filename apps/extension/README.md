# BrowserPop extension

BrowserPop is a local-first Manifest V3 attention tracker, focus timer, and site
blocker for Chromium browsers and Firefox.

Only the active tab in the focused browser window can accrue website time.
Private windows, browser-owned pages, background tabs, and excluded hostnames
are ignored. Foreground media remains active during playback; other activity
becomes idle after the configured threshold (five minutes by default).

## Configuration

Copy `.env.example` to `.env` and set:

```bash
VITE_CONVEX_URL=https://your-deployment.convex.cloud
VITE_DASHBOARD_URL=http://localhost:5173
```

The dashboard URL is used for the secure extension-pairing flow. Production
builds must use the deployed HTTPS dashboard URL. The exact value returned by
`browser.identity.getRedirectURL("browserpop")` must also be present in both
the web app's `VITE_EXTENSION_REDIRECT_URLS` and the Convex deployment's
`BROWSERPOP_EXTENSION_REDIRECT_URLS` comma-separated allowlists.

## Build

From the monorepo root:

```bash
pnpm install
pnpm --filter extension build
pnpm --filter extension validate
```

Build outputs:

- `apps/extension/dist/chromium` for Chrome, Edge, Brave, and other Chromium
  browsers;
- `apps/extension/dist/firefox` for Firefox.

## Load locally

For Chromium, open the browser's extensions page, enable developer mode, choose
**Load unpacked**, and select `dist/chromium`.

For Firefox, open `about:debugging#/runtime/this-firefox`, choose **Load
Temporary Add-on**, and select `dist/firefox/manifest.json`.

## Smoke test

1. Connect the extension to a dashboard account and confirm the device appears.
2. Browse two distinct subdomains and confirm each is reported independently.
3. Switch tabs/windows and confirm only the foreground site accrues time.
4. Leave the computer idle past the threshold and confirm idle time is separate.
5. Play muted and audible foreground media and confirm it is classified as media.
6. Start a focus session and drag, minimize, hide, and finish the focus island.
7. Add a block rule, go offline, and confirm it still redirects locally.
8. Connect a second device and confirm overlap is visible but headline time is
   deduplicated.
9. Open a private window and confirm no activity is uploaded.
10. Revoke the device and confirm its credential can no longer synchronize.

## Quality checks

```bash
pnpm --filter extension test
pnpm --filter extension check-types
pnpm --filter extension build
pnpm --filter extension validate
```
