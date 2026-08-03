type BrowserGlobals = typeof globalThis & {
	browser?: typeof chrome;
	chrome?: typeof chrome;
};

const globals = globalThis as BrowserGlobals;
const candidate = globals.browser ?? globals.chrome;

export const browserApi = candidate?.storage?.local ? candidate : null;

export function requireBrowserApi(): typeof chrome {
	if (!browserApi) throw new Error("Browser extension APIs are unavailable.");
	return browserApi;
}
