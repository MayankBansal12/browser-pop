import { api } from "@browser-pop/backend/convex/_generated/api";
import type { Id } from "@browser-pop/backend/convex/_generated/dataModel";
import { ConvexHttpClient } from "convex/browser";
import { ACCOUNT_KEY, type ExtensionAccount } from "./account";
import { requireBrowserApi } from "./browser";
import {
	applyRulePatch,
	canRebaseRules,
	createRulePatch,
	type SyncedRule,
} from "./rule-merge";
import { STATE_KEY, SYNC_DIRTY_KEY } from "./storage";
import type { ExtensionState, FocusSession } from "./types";

const SYNC_REVISION_KEY = "browserPopBlockRulesRevision";
const SYNC_BASE_RULES_KEY = "browserPopBlockRulesBase";
const CLOUD_SESSION_MARKER_KEY = "browserPopCloudSessionMarker";
export const TRACKING_EXCLUSIONS_KEY = "browserPopTrackingExclusions";
export const IDLE_THRESHOLD_KEY = "browserPopIdleThresholdSeconds";
const ISLAND_PREFS_KEY = "browserPopIslandPreferences";
let cloudQueue = Promise.resolve();

function sessionFingerprint(session: FocusSession | null) {
	return session
		? `${session.startedAt ?? 0}:${session.endsAt}:${session.task ?? ""}`
		: "none";
}

async function loadConnection() {
	const browser = requireBrowserApi();
	const result = await browser.storage.local.get([
		ACCOUNT_KEY,
		STATE_KEY,
		SYNC_REVISION_KEY,
		SYNC_BASE_RULES_KEY,
		SYNC_DIRTY_KEY,
	]);
	return {
		browser,
		account: result[ACCOUNT_KEY] as ExtensionAccount | undefined,
		state: result[STATE_KEY] as ExtensionState | undefined,
		revision: (result[SYNC_REVISION_KEY] as number | undefined) ?? 0,
		baseRules: result[SYNC_BASE_RULES_KEY] as SyncedRule[] | undefined,
		dirty: result[SYNC_DIRTY_KEY] === true,
	};
}

function syncedRules(sites: ExtensionState["sites"]): SyncedRule[] {
	return sites.map(({ hostname, enabled, createdAt }) => ({
		hostname,
		enabled,
		createdAt,
	}));
}

function localSites(rules: SyncedRule[]): ExtensionState["sites"] {
	return rules.map((rule) => ({
		id: `cloud-${rule.hostname}`,
		...rule,
		includeSubdomains: true,
	}));
}

export async function syncCloudState() {
	const { browser, account, state, revision, baseRules, dirty } =
		await loadConnection();
	if (!account || !state) return "signed-out" as const;
	const client = new ConvexHttpClient(account.convexUrl);
	const credentials = {
		deviceId: account.deviceId as Id<"devices">,
		deviceCredential: account.deviceCredential,
	};
	let cloud = await client.query(api.sync.pull, credentials);
	if (dirty) {
		if (!canRebaseRules(baseRules, revision, cloud.blockRulesRevision)) {
			return "conflict" as const;
		}
		const patch = createRulePatch(
			baseRules ?? cloud.blockRules,
			syncedRules(state.sites),
		);
		let merged = applyRulePatch(cloud.blockRules, patch);
		let applied = false;
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const push = await client.mutation(api.sync.pushBlockRules, {
				...credentials,
				baseRevision: cloud.blockRulesRevision,
				rules: merged,
			});
			if (push.applied) {
				applied = true;
				break;
			}
			cloud = await client.query(api.sync.pull, credentials);
			merged = applyRulePatch(cloud.blockRules, patch);
		}
		if (!applied) {
			await browser.storage.local.set({
				[STATE_KEY]: { ...state, sites: localSites(merged) },
				[SYNC_REVISION_KEY]: cloud.blockRulesRevision,
				[SYNC_BASE_RULES_KEY]: cloud.blockRules,
				[SYNC_DIRTY_KEY]: true,
			});
			return "conflict" as const;
		}
		cloud = await client.query(api.sync.pull, credentials);
	}
	const cloudSession = cloud.focusSession as FocusSession | null;
	const islandResult = await browser.storage.local.get(ISLAND_PREFS_KEY);
	const islandPreferences =
		(islandResult[ISLAND_PREFS_KEY] as Record<string, unknown> | undefined) ??
		{};
	const nextState: ExtensionState = {
		...state,
		sites: localSites(cloud.blockRules),
		session: cloudSession,
	};
	await browser.storage.local.set({
		[STATE_KEY]: nextState,
		[SYNC_REVISION_KEY]: cloud.blockRulesRevision,
		[SYNC_BASE_RULES_KEY]: cloud.blockRules,
		[SYNC_DIRTY_KEY]: false,
		[CLOUD_SESSION_MARKER_KEY]: sessionFingerprint(cloudSession),
		[TRACKING_EXCLUSIONS_KEY]: cloud.trackingExclusions ?? [],
		[IDLE_THRESHOLD_KEY]: cloud.preferences?.idleThresholdSeconds ?? 300,
		[ISLAND_PREFS_KEY]: {
			...islandPreferences,
			hidden: cloud.preferences?.focusIslandHidden ?? false,
		},
	});
	return "synced" as const;
}

export async function pushFocusState(session: FocusSession | null) {
	const { browser, account } = await loadConnection();
	if (!account) return;
	const markerResult = await browser.storage.local.get(
		CLOUD_SESSION_MARKER_KEY,
	);
	const fingerprint = sessionFingerprint(session);
	if (markerResult[CLOUD_SESSION_MARKER_KEY] === fingerprint) {
		await browser.storage.local.remove(CLOUD_SESSION_MARKER_KEY);
		return;
	}
	const client = new ConvexHttpClient(account.convexUrl);
	await client.mutation(api.sync.setFocusSession, {
		deviceId: account.deviceId as Id<"devices">,
		deviceCredential: account.deviceCredential,
		session: session
			? {
					startedAt: session.startedAt ?? Date.now(),
					endsAt: session.endsAt,
					task: session.task,
				}
			: null,
	});
}

export function queueCloudSync() {
	cloudQueue = cloudQueue
		.then(async () => {
			await syncCloudState();
		})
		.catch((error) => console.warn("BrowserPop cloud sync deferred", error));
}

export function queueFocusPush(session: FocusSession | null) {
	cloudQueue = cloudQueue
		.then(() => pushFocusState(session))
		.catch((error) => console.warn("BrowserPop focus sync deferred", error));
}
