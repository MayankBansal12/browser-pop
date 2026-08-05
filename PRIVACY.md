# BrowserPop privacy

BrowserPop is designed to measure browser attention without collecting page
content.

## Data BrowserPop processes

When signed in, BrowserPop sends the following to the configured Convex
deployment:

- the exact hostname of the foreground website, such as `docs.google.com`;
- activity start and end timestamps, duration, and whether foreground media was
  playing;
- a random installation identifier and the device name shown in the dashboard;
- focus-session tasks, block rules, and product preferences;
- account profile details supplied by the authentication provider, such as name
  and email address.

BrowserPop does not send full URLs, URL paths, query parameters, page titles,
search terms, page text, form input, or private/incognito activity. Idle periods
are stored separately and are never attributed to a website.

Firefox users may optionally allow BrowserPop to use browser and operating
system details to create a friendlier default device name. If declined, a
generic device name is used.

## Purpose and sharing

The data is used only to provide personal time reports, cross-device sync,
focus sessions, and website blocking. The configured Convex deployment stores
application data and Clerk handles account authentication. BrowserPop does not
sell activity data or use it for advertising.

## Control and deletion

Users can exclude exact hostnames, choose a 90-day or one-year retention period,
download a JSON export, revoke individual devices, or permanently delete their
account from Dashboard → Settings. Private browsing is always excluded.

## Local data

The extension keeps a local cache and an offline upload queue so tracking and
blocking continue during network interruptions. Revoking a device invalidates
its server credential. Removing the extension deletes data held by that browser
according to the browser's extension-storage behavior.

## Deployment contact

Before public release, the operator must add a support email and the production
privacy-policy URL required by the Chrome Web Store, Microsoft Edge Add-ons,
and Firefox Add-ons.
