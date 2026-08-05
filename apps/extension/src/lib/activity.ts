export type ActivityKind = "active" | "media" | "idle";

export type ActivityObservation = {
	tabId: number | null;
	hostname: string | null;
	incognito: boolean;
	windowFocused: boolean;
	idleState: "active" | "idle" | "locked";
	mediaPlaying: boolean;
};

export type OpenActivity = {
	eventId: string;
	tabId: number | null;
	hostname: string | null;
	kind: ActivityKind;
	startedAt: number;
	lastObservedAt: number;
};

export type ActivityInterval = {
	eventId: string;
	hostname?: string;
	kind: ActivityKind;
	startedAt: number;
	endedAt: number;
	durationMs: number;
};

export type TrackerState = {
	version: 1;
	current: OpenActivity | null;
};

export type TrackerTransition = {
	state: TrackerState;
	closed: ActivityInterval[];
};

export const MAX_UNOBSERVED_ACTIVE_MS = 2 * 60_000;

export function createTrackerState(): TrackerState {
	return { version: 1, current: null };
}

export function hostnameForTracking(url: string | undefined): string | null {
	if (!url) return null;
	try {
		const parsed = new URL(url);
		if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
			return null;
		return parsed.hostname.toLowerCase().replace(/\.$/, "") || null;
	} catch {
		return null;
	}
}

function activityFromObservation(
	observation: ActivityObservation,
): Pick<OpenActivity, "tabId" | "hostname" | "kind"> | null {
	if (
		!observation.windowFocused ||
		observation.incognito ||
		observation.tabId === null ||
		observation.hostname === null
	) {
		return null;
	}
	if (observation.idleState !== "active") {
		return { tabId: observation.tabId, hostname: null, kind: "idle" };
	}
	return {
		tabId: observation.tabId,
		hostname: observation.hostname,
		kind: observation.mediaPlaying ? "media" : "active",
	};
}

function sameActivity(
	current: OpenActivity,
	next: Pick<OpenActivity, "tabId" | "hostname" | "kind">,
) {
	return (
		current.tabId === next.tabId &&
		current.hostname === next.hostname &&
		current.kind === next.kind
	);
}

function closeActivity(
	current: OpenActivity,
	now: number,
): ActivityInterval | null {
	const naturalEnd = Math.max(current.startedAt, now);
	const endedAt =
		current.kind === "idle"
			? naturalEnd
			: Math.min(naturalEnd, current.lastObservedAt + MAX_UNOBSERVED_ACTIVE_MS);
	if (endedAt <= current.startedAt) return null;
	return {
		eventId: current.eventId,
		...(current.hostname ? { hostname: current.hostname } : {}),
		kind: current.kind,
		startedAt: current.startedAt,
		endedAt,
		durationMs: endedAt - current.startedAt,
	};
}

export function transitionTracker(
	state: TrackerState,
	observation: ActivityObservation,
	now: number,
	nextEventId: string,
	checkpoint = false,
): TrackerTransition {
	const next = activityFromObservation(observation);
	const current = state.current;
	if (current && next && sameActivity(current, next) && !checkpoint) {
		return {
			state: {
				...state,
				current: { ...current, lastObservedAt: now },
			},
			closed: [],
		};
	}

	const closed = state.current ? closeActivity(state.current, now) : null;
	return {
		state: {
			version: 1,
			current: next
				? {
						eventId: nextEventId,
						...next,
						startedAt: now,
						lastObservedAt: now,
					}
				: null,
		},
		closed: closed ? [closed] : [],
	};
}
