import { ACCOUNT_KEY } from "./lib/account";
import {
	type ActivityObservation,
	hostnameForTracking,
	transitionTracker,
} from "./lib/activity";
import { syncActivityOutbox } from "./lib/activity-sync";
import { requireBrowserApi } from "./lib/browser";
import {
	IDLE_THRESHOLD_KEY,
	queueCloudSync,
	queueFocusPush,
	TRACKING_EXCLUSIONS_KEY,
} from "./lib/cloud-sync";
import { createDefaultState } from "./lib/defaults";
import { getBlockingReason } from "./lib/schedule";
import { loadState, STATE_KEY, saveState } from "./lib/storage";
import {
	loadTrackerState,
	saveTrackerTransition,
} from "./lib/tracking-storage";
import type { ExtensionState } from "./lib/types";

const TICK_ALARM = "browser-pop-schedule-tick";
const SESSION_END_ALARM = "browser-pop-session-end";
const api = requireBrowserApi();
let injectedSessionEndsAt: number | null = null;
let trackingQueue = Promise.resolve();

async function isMediaPlaying(tab: chrome.tabs.Tab): Promise<boolean> {
	if (tab.id === undefined) return false;
	try {
		const results = await api.scripting.executeScript({
			target: { tabId: tab.id, allFrames: true },
			func: () =>
				Array.from(document.querySelectorAll("audio,video")).some((element) => {
					const media = element as HTMLMediaElement;
					return !media.paused && !media.ended && media.readyState >= 2;
				}),
		});
		return (
			results.some((result) => result.result === true) || tab.audible === true
		);
	} catch {
		return tab.audible === true;
	}
}

async function observeForeground(): Promise<ActivityObservation> {
	const trackingSettings = await api.storage.local.get([
		IDLE_THRESHOLD_KEY,
		TRACKING_EXCLUSIONS_KEY,
	]);
	const idleThreshold =
		(trackingSettings[IDLE_THRESHOLD_KEY] as number | undefined) ?? 300;
	const exclusions = new Set(
		(trackingSettings[TRACKING_EXCLUSIONS_KEY] as string[] | undefined) ?? [],
	);
	const idleState = await api.idle.queryState(idleThreshold);
	const focusedWindow = await api.windows.getLastFocused();
	const windowFocused =
		focusedWindow.focused && focusedWindow.id !== api.windows.WINDOW_ID_NONE;
	if (!windowFocused || focusedWindow.id === undefined) {
		return {
			tabId: null,
			hostname: null,
			incognito: false,
			windowFocused: false,
			idleState,
			mediaPlaying: false,
		};
	}
	const [tab] = await api.tabs.query({
		active: true,
		windowId: focusedWindow.id,
	});
	const hostname = hostnameForTracking(tab?.url);
	return {
		tabId: tab?.id ?? null,
		hostname: hostname && !exclusions.has(hostname) ? hostname : null,
		incognito: tab?.incognito ?? false,
		windowFocused,
		idleState,
		mediaPlaying: tab ? await isMediaPlaying(tab) : false,
	};
}

async function reconcileActivity(checkpoint = false): Promise<void> {
	const [state, observation] = await Promise.all([
		loadTrackerState(),
		observeForeground(),
	]);
	const result = transitionTracker(
		state,
		observation,
		Date.now(),
		crypto.randomUUID(),
		checkpoint,
	);
	await saveTrackerTransition(result.state, result.closed);
	if (checkpoint) await syncActivityOutbox();
}

function queueActivityReconcile(checkpoint = false) {
	trackingQueue = trackingQueue
		.then(() => reconcileActivity(checkpoint))
		.catch((error) =>
			console.error("BrowserPop tracking reconcile failed", error),
		);
}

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
	queueActivityReconcile();
	queueCloudSync();
});

api.runtime.onStartup.addListener(() => {
	void Promise.all([scheduleTick(), reconcile()]);
	queueActivityReconcile(true);
	queueCloudSync();
});

api.alarms.onAlarm.addListener((alarm) => {
	if (alarm.name === TICK_ALARM || alarm.name === SESSION_END_ALARM) {
		void reconcile();
		if (alarm.name === TICK_ALARM) queueActivityReconcile(true);
		if (alarm.name === TICK_ALARM) queueCloudSync();
	}
});

api.tabs.onActivated.addListener(() => queueActivityReconcile());
api.tabs.onUpdated.addListener((_tabId, changeInfo) => {
	if (changeInfo.url || changeInfo.status || changeInfo.audible !== undefined) {
		queueActivityReconcile();
	}
});
api.tabs.onRemoved.addListener(() => queueActivityReconcile());
api.windows.onFocusChanged.addListener(() => queueActivityReconcile());
api.idle.onStateChanged.addListener(() => queueActivityReconcile());

api.storage.onChanged.addListener((changes, areaName) => {
	if (areaName !== "local") return;
	if (changes[STATE_KEY]) {
		void reconcile();
		const state = changes[STATE_KEY].newValue as ExtensionState | undefined;
		if (state) queueFocusPush(state.session);
		queueCloudSync();
	}
	if (changes[ACCOUNT_KEY]?.newValue) {
		void loadState().then((state) => {
			queueFocusPush(state.session);
			queueCloudSync();
		});
	}
});

api.runtime.onMessage.addListener((message, sender) => {
	if (message?.type === "CLOSE_BLOCKED_TAB" && sender.tab?.id !== undefined) {
		void api.tabs.remove(sender.tab.id);
	}
	if (message?.type === "MEDIA_STATE_CHANGED") queueActivityReconcile();
});

void Promise.all([scheduleTick(), reconcile()]);
queueActivityReconcile(true);
queueCloudSync();
