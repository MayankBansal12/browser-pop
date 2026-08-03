import { requireBrowserApi } from "./lib/browser";
import { createDefaultState } from "./lib/defaults";
import { getBlockingReason } from "./lib/schedule";
import { loadState, STATE_KEY, saveState } from "./lib/storage";
import type { ExtensionState } from "./lib/types";

const TICK_ALARM = "browser-pop-schedule-tick";
const SESSION_END_ALARM = "browser-pop-session-end";
const api = requireBrowserApi();
let injectedSessionEndsAt: number | null = null;

async function ensureState(): Promise<ExtensionState> {
	const result = await api.storage.local.get(STATE_KEY);
	if (result[STATE_KEY]) return loadState();
	const state = createDefaultState();
	await saveState(state);
	return state;
}

async function updateDynamicRules(state: ExtensionState): Promise<void> {
	const currentRules = await api.declarativeNetRequest.getDynamicRules();
	const removeRuleIds = currentRules.map((rule) => rule.id);
	const blockingActive = getBlockingReason(state) !== null;
	const activeSites = blockingActive
		? state.sites.filter((site) => site.enabled).slice(0, 1000)
		: [];

	const addRules: chrome.declarativeNetRequest.Rule[] = activeSites.map(
		(site, index) => ({
			id: index + 1,
			priority: 1,
			action: {
				type: "redirect" as chrome.declarativeNetRequest.RuleActionType,
				redirect: { extensionPath: "/blocked.html" },
			},
			condition: {
				urlFilter: `||${site.hostname}^`,
				resourceTypes: [
					"main_frame" as chrome.declarativeNetRequest.ResourceType,
				],
			},
		}),
	);

	await api.declarativeNetRequest.updateDynamicRules({
		removeRuleIds,
		addRules,
	});

	await api.action.setBadgeText({
		text: blockingActive && activeSites.length > 0 ? "ON" : "",
	});
	await api.action.setBadgeBackgroundColor({ color: "#D94B2B" });
}

async function ensureFocusDock(state: ExtensionState): Promise<void> {
	if (!state.session || state.session.endsAt <= Date.now()) return;
	if (injectedSessionEndsAt === state.session.endsAt) return;
	injectedSessionEndsAt = state.session.endsAt;
	const tabs = await api.tabs.query({});
	await Promise.allSettled(
		tabs
			.filter(
				(tab): tab is chrome.tabs.Tab & { id: number } =>
					tab.id !== undefined &&
					Boolean(
						tab.url?.startsWith("http://") || tab.url?.startsWith("https://"),
					),
			)
			.map((tab) =>
				api.scripting.executeScript({
					target: { tabId: tab.id },
					files: ["content.js"],
				}),
			),
	);
}

async function reconcile(): Promise<void> {
	const state = await ensureState();
	if (!state.session) injectedSessionEndsAt = null;
	if (state.session && state.session.endsAt <= Date.now()) {
		const updated = { ...state, session: null };
		await saveState(updated);
		await api.alarms.clear(SESSION_END_ALARM);
		await updateDynamicRules(updated);
		return;
	}
	await api.alarms.clear(SESSION_END_ALARM);
	if (state.session) {
		api.alarms.create(SESSION_END_ALARM, { when: state.session.endsAt });
	}
	await Promise.all([updateDynamicRules(state), ensureFocusDock(state)]);
}

async function scheduleTick(): Promise<void> {
	await api.alarms.clear(TICK_ALARM);
	api.alarms.create(TICK_ALARM, {
		delayInMinutes: 0.1,
		periodInMinutes: 1,
	});
}

api.runtime.onInstalled.addListener(() => {
	void ensureState().then(() => Promise.all([scheduleTick(), reconcile()]));
});

api.runtime.onStartup.addListener(() => {
	void Promise.all([scheduleTick(), reconcile()]);
});

api.alarms.onAlarm.addListener((alarm) => {
	if (alarm.name === TICK_ALARM || alarm.name === SESSION_END_ALARM) {
		void reconcile();
	}
});

api.storage.onChanged.addListener((changes, areaName) => {
	if (areaName === "local" && changes[STATE_KEY]) void reconcile();
});

api.runtime.onMessage.addListener((message, sender) => {
	if (message?.type === "CLOSE_BLOCKED_TAB" && sender.tab?.id !== undefined) {
		void api.tabs.remove(sender.tab.id);
	}
});

void Promise.all([scheduleTick(), reconcile()]);
