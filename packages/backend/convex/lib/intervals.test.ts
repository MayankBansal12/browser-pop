import { describe, expect, it } from "vitest";
import { summarizeIntervals, unionDuration } from "./intervals";

describe("cross-device interval aggregation", () => {
	it("deduplicates overlapping spans", () => {
		expect(
			unionDuration([
				{ startedAt: 0, endedAt: 10 },
				{ startedAt: 5, endedAt: 15 },
				{ startedAt: 20, endedAt: 25 },
			]),
		).toBe(20);
	});

	it("keeps device lanes while deduplicating the headline", () => {
		const result = summarizeIntervals(
			[
				{
					deviceId: "laptop",
					hostname: "docs.google.com",
					kind: "active",
					startedAt: 0,
					endedAt: 10,
				},
				{
					deviceId: "desktop",
					hostname: "youtube.com",
					kind: "media",
					startedAt: 5,
					endedAt: 15,
				},
			],
			0,
			20,
		);
		expect(result.uniqueAttentionMs).toBe(15);
		expect(result.devices).toEqual([
			{ key: "laptop", durationMs: 10 },
			{ key: "desktop", durationMs: 10 },
		]);
	});

	it("excludes idle from attention and site totals", () => {
		const result = summarizeIntervals(
			[{ deviceId: "a", kind: "idle", startedAt: 0, endedAt: 100 }],
			0,
			100,
		);
		expect(result.uniqueAttentionMs).toBe(0);
		expect(result.idleMs).toBe(100);
		expect(result.sites).toEqual([]);
	});

	it("clips intervals cleanly to report boundaries", () => {
		const result = summarizeIntervals(
			[
				{
					deviceId: "a",
					hostname: "docs.google.com",
					kind: "active",
					startedAt: 0,
					endedAt: 200,
				},
			],
			50,
			150,
		);
		expect(result.uniqueAttentionMs).toBe(100);
		expect(result.timeline[0]).toMatchObject({ startedAt: 50, endedAt: 150 });
	});
});
