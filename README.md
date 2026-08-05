# BrowserPop

BrowserPop is a WakaTime-style attention tracker for the browser. It combines
foreground-only time tracking, cross-device reporting, focus sessions, a
movable focus island, and offline-capable website blocking.

## Applications

- `apps/extension`: Chromium and Firefox extension.
- `apps/web`: authenticated reporting and account dashboard.
- `packages/backend`: Convex schema, ingestion, synchronization, and reports.

## Local setup

```bash
pnpm install
pnpm run dev:setup
```

Configure Clerk with Google OAuth and email magic links. Then set:

```bash
# apps/web/.env
VITE_CONVEX_URL=https://your-deployment.convex.cloud
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
VITE_EXTENSION_REDIRECT_URLS=https://your-extension-id.chromiumapp.org/browserpop,https://your-firefox-id.extensions.allizom.org/browserpop

# Convex deployment environment
CLERK_JWT_ISSUER_DOMAIN=https://your-instance.clerk.accounts.dev
BROWSERPOP_EXTENSION_REDIRECT_URLS=https://your-extension-id.chromiumapp.org/browserpop,https://your-firefox-id.extensions.allizom.org/browserpop

# apps/extension/.env
VITE_CONVEX_URL=https://your-deployment.convex.cloud
VITE_DASHBOARD_URL=http://localhost:5173
```

Set both redirect allowlists to the exact HTTPS values returned by
`browser.identity.getRedirectURL("browserpop")` in the BrowserPop Chromium and
Firefox builds. Configure the Convex value with
`pnpm --filter @browser-pop/backend exec convex env set` or in the Convex
dashboard; pairing fails closed when either allowlist is missing.

The development Convex deployment intentionally uses
`https://browser-pop.invalid` until a real Clerk issuer is supplied, so auth
fails closed rather than falling back to an insecure development identity.

Start the stack with `pnpm dev`. Open the web app at
`http://localhost:5173`, then build and load the extension following
`apps/extension/README.md`.

## Data model

The extension records bounded activity intervals containing hostname, device,
timestamps, and classification (`active`, `media`, or `idle`). It never sends
full URLs, paths, query parameters, page titles, page content, or private-window
activity. Convex deduplicates event and batch retries and computes the account
headline as the union of overlapping device intervals.

See [PRIVACY.md](./PRIVACY.md) for the complete data-handling summary.

## Verification

```bash
pnpm check
pnpm check-types
pnpm --filter @browser-pop/backend test
pnpm --filter extension test
pnpm build
pnpm --filter extension validate
```
