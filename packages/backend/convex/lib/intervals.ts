export type ReportInterval = {
	deviceId: string;
	hostname?: string;
	kind: "active" | "media" | "idle";
	startedAt: number;
	endedAt: number;
};

type Span = { startedAt: number; endedAt: number };

export function unionDuration(spans: Span[]): number {
	const ordered = spans
		.filter((span) => span.endedAt > span.startedAt)
		.sort((a, b) => a.startedAt - b.startedAt);
	let total = 0;
	let start = 0;
	let end = 0;
	for (const span of ordered) {
		if (span.startedAt > end) {
			if (end > start) total += end - start;
			start = span.startedAt;
			end = span.endedAt;
		} else {
			end = Math.max(end, span.endedAt);
		}
	}
	return total + Math.max(0, end - start);
}

export function summarizeIntervals(
	intervals: ReportInterval[],
	start: number,
	end: number,
) {
	const clipped = intervals
		.map((interval) => ({
			...interval,
			startedAt: Math.max(start, interval.startedAt),
			endedAt: Math.min(end, interval.endedAt),
		}))
		.filter((interval) => interval.endedAt > interval.startedAt);
	const attention = clipped.filter((interval) => interval.kind !== "idle");
	const grouped = <K extends string>(
		items: ReportInterval[],
		keyFor: (item: ReportInterval) => K | undefined,
	) => {
		const groups = new Map<K, ReportInterval[]>();
		for (const item of items) {
			const key = keyFor(item);
			if (!key) continue;
			groups.set(key, [...(groups.get(key) ?? []), item]);
		}
		return [...groups].map(([key, values]) => ({
			key,
			durationMs: unionDuration(values),
		}));
	};

	return {
		uniqueAttentionMs: unionDuration(attention),
		activeMs: unionDuration(
			attention.filter((interval) => interval.kind === "active"),
		),
		mediaMs: unionDuration(
			attention.filter((interval) => interval.kind === "media"),
		),
		idleMs: unionDuration(
			clipped.filter((interval) => interval.kind === "idle"),
		),
		sites: grouped(attention, (interval) => interval.hostname).sort(
			(a, b) => b.durationMs - a.durationMs,
		),
		devices: grouped(attention, (interval) => interval.deviceId).sort(
			(a, b) => b.durationMs - a.durationMs,
		),
		timeline: clipped.sort((a, b) => a.startedAt - b.startedAt),
	};
}
