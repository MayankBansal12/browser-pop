import { describe, expect, it } from "vitest";
import { createDefaultState } from "./defaults";
import { getBlockingReason, isScheduleActive } from "./schedule";

const monday = new Date("2026-08-03T00:00:00.000Z");

describe("isScheduleActive", () => {
	it("handles a daytime range", () => {
		const state = createDefaultState();
		const schedule = {
			...state.schedule,
			enabled: true,
			timezone: "UTC",
			weekdays: [1],
			startMinutes: 9 * 60,
			endMinutes: 17 * 60,
		};
		expect(
			isScheduleActive(schedule, new Date(monday.getTime() + 10 * 3_600_000)),
		).toBe(true);
		expect(
			isScheduleActive(schedule, new Date(monday.getTime() + 18 * 3_600_000)),
		).toBe(false);
	});

	it("handles both halves of an overnight range", () => {
		const state = createDefaultState();
		const schedule = {
			...state.schedule,
			enabled: true,
			timezone: "UTC",
			weekdays: [1],
			startMinutes: 22 * 60,
			endMinutes: 6 * 60,
		};
		expect(
			isScheduleActive(schedule, new Date("2026-08-03T23:00:00.000Z")),
		).toBe(true);
		expect(
			isScheduleActive(schedule, new Date("2026-08-04T02:00:00.000Z")),
		).toBe(true);
		expect(
			isScheduleActive(schedule, new Date("2026-08-04T12:00:00.000Z")),
		).toBe(false);
	});
});

describe("getBlockingReason", () => {
	it("lets a focus session override an inactive schedule", () => {
		const state = createDefaultState();
		state.schedule.enabled = true;
		state.schedule.timezone = "UTC";
		state.schedule.weekdays = [];
		state.session = { endsAt: monday.getTime() + 60_000 };
		expect(getBlockingReason(state, monday)).toBe("session");
	});

	it("uses always-on blocking when no schedule is enabled", () => {
		const state = createDefaultState();
		expect(getBlockingReason(state, monday)).toBe("always");
		state.blockerEnabled = false;
		expect(getBlockingReason(state, monday)).toBeNull();
	});
});
