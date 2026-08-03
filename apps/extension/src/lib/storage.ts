import { browserApi } from "./browser";
import { createDefaultState } from "./defaults";
import type { ExtensionState } from "./types";

const STATE_KEY = "browserPopState";
let previewState = createDefaultState();

export async function loadState(): Promise<ExtensionState> {
	const defaults = createDefaultState();
	if (!browserApi) return structuredClone(previewState);
	const result = await browserApi.storage.local.get(STATE_KEY);
	const stored = result[STATE_KEY] as Partial<ExtensionState> | undefined;
	if (!stored) return defaults;

	return {
		...defaults,
		...stored,
		schedule: { ...defaults.schedule, ...stored.schedule },
		messages: Array.isArray(stored.messages)
			? stored.messages
			: defaults.messages,
		sites: Array.isArray(stored.sites) ? stored.sites : [],
	};
}

export async function saveState(state: ExtensionState): Promise<void> {
	if (!browserApi) {
		previewState = structuredClone(state);
		return;
	}
	await browserApi.storage.local.set({ [STATE_KEY]: state });
}

export function subscribeToState(
	callback: (state: ExtensionState) => void,
): () => void {
	const listener = (
		changes: Record<string, chrome.storage.StorageChange>,
		areaName: string,
	) => {
		if (areaName === "local" && changes[STATE_KEY]?.newValue) {
			callback(changes[STATE_KEY].newValue as ExtensionState);
		}
	};
	const api = browserApi;
	if (!api) return () => undefined;
	api.storage.onChanged.addListener(listener);
	return () => api.storage.onChanged.removeListener(listener);
}

export { STATE_KEY };
