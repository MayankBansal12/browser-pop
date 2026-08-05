import { describe, expect, it } from "vitest";
import {
	type ActivityObservation,
	createTrackerState,
	hostnameForTracking,
	MAX_UNOBSERVED_ACTIVE_MS,
	transitionTracker,
} from "./activity";

const foreground: ActivityObservation = {
	tabId: 1,
	hostname: "docs.google.com",
	incognito: false,
	windowFocused: true,
	idleState: "active",
	mediaPlaying: false,
};

describe("foreground activity tracker", () => {
	it("keeps subdomains independent and closes on navigation", () => {
		const started = transitionTracker(createTrackerState(), foreground, 0, "a");
		const changed = transitionTracker(
			started.state,
			{ ...foreground, hostname: "mail.google.com" },
			1_000,
			"b",
		);
		expect(changed.closed[0]).toMatchObject({
			hostname: "docs.google.com",
			durationMs: 1_000,
		});
		expect(changed.state.current?.hostname).toBe("mail.google.com");
	});

	it("records media as active attention without merging its category", () => {
		const started = transitionTracker(createTrackerState(), foreground, 0, "a");
		const media = transitionTracker(
			started.state,
			{ ...foreground, mediaPlaying: true },
			5_000,
			"b",
		);
		expect(media.closed[0].kind).toBe("active");
		expect(media.state.current?.kind).toBe("media");
	});

	it("does not track background windows or private tabs", () => {
		for (const observation of [
			{ ...foreground, windowFocused: false },
			{ ...foreground, incognito: true },
		]) {
			const result = transitionTracker(
				createTrackerState(),
				observation,
				0,
				"a",
			);
			expect(result.state.current).toBeNull();
		}
	});

	it("stores idle separately without attributing it to a hostname", () => {
		const result = transitionTracker(
			createTrackerState(),
			{ ...foreground, idleState: "idle" },
			0,
			"idle-a",
		);
		expect(result.state.current).toMatchObject({
			kind: "idle",
			hostname: null,
		});
	});

	it("checkpoints continuous activity and starts a new interval", () => {
		const started = transitionTracker(createTrackerState(), foreground, 0, "a");
		const checkpoint = transitionTracker(
			started.state,
			foreground,
			60_000,
			"b",
			true,
		);
		expect(checkpoint.closed[0].durationMs).toBe(60_000);
		expect(checkpoint.state.current?.eventId).toBe("b");
	});

	it("caps active time after an unobserved suspension", () => {
		const started = transitionTracker(createTrackerState(), foreground, 0, "a");
		const stopped = transitionTracker(
			started.state,
			{ ...foreground, windowFocused: false },
			60 * 60_000,
			"b",
		);
		expect(stopped.closed[0].durationMs).toBe(MAX_UNOBSERVED_ACTIVE_MS);
	});

	it("recovers from the system clock moving backwards", () => {
		const started = transitionTracker(
			createTrackerState(),
			foreground,
			10_000,
			"a",
		);
		const movedBack = transitionTracker(
			started.state,
			{ ...foreground, hostname: "mail.google.com" },
			5_000,
			"b",
		);
		expect(movedBack.closed).toEqual([]);
		expect(movedBack.state.current).toMatchObject({
			eventId: "b",
			startedAt: 5_000,
			hostname: "mail.google.com",
		});
	});

	it("accepts only web URLs and preserves the full hostname", () => {
		expect(hostnameForTracking("https://Mail.Google.com/inbox?q=secret")).toBe(
			"mail.google.com",
		);
		expect(hostnameForTracking("chrome://settings")).toBeNull();
		expect(hostnameForTracking("about:blank")).toBeNull();
	});
});
