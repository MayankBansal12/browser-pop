import {
	type ActivityInterval,
	createTrackerState,
	type TrackerState,
} from "./activity";
import { requireBrowserApi } from "./browser";

export const TRACKER_STATE_KEY = "browserPopTrackerState";
export const TRACKER_OUTBOX_KEY = "browserPopActivityOutbox";
const MAX_OUTBOX_INTERVALS = 20_000;

export async function loadTrackerState(): Promise<TrackerState> {
	const api = requireBrowserApi();
	const result = await api.storage.local.get(TRACKER_STATE_KEY);
	const stored = result[TRACKER_STATE_KEY] as TrackerState | undefined;
	return stored?.version === 1 ? stored : createTrackerState();
}

export async function saveTrackerTransition(
	state: TrackerState,
	closed: ActivityInterval[],
): Promise<void> {
	const api = requireBrowserApi();
	const result = await api.storage.local.get(TRACKER_OUTBOX_KEY);
	const existing = Array.isArray(result[TRACKER_OUTBOX_KEY])
		? (result[TRACKER_OUTBOX_KEY] as ActivityInterval[])
		: [];
	const outbox = [...existing, ...closed].slice(-MAX_OUTBOX_INTERVALS);
	await api.storage.local.set({
		[TRACKER_STATE_KEY]: state,
		[TRACKER_OUTBOX_KEY]: outbox,
	});
}

export async function loadOutbox(): Promise<ActivityInterval[]> {
	const result =
		await requireBrowserApi().storage.local.get(TRACKER_OUTBOX_KEY);
	return Array.isArray(result[TRACKER_OUTBOX_KEY])
		? (result[TRACKER_OUTBOX_KEY] as ActivityInterval[])
		: [];
}

export async function acknowledgeOutbox(eventIds: string[]): Promise<void> {
	const api = requireBrowserApi();
	const acknowledged = new Set(eventIds);
	const current = await loadOutbox();
	await api.storage.local.set({
		[TRACKER_OUTBOX_KEY]: current.filter(
			(interval) => !acknowledged.has(interval.eventId),
		),
	});
}
