import type {
	BlockingReason,
	ExtensionState,
	RecurringSchedule,
} from "./types";

const WEEKDAY_INDEX: Record<string, number> = {
	Sun: 0,
	Mon: 1,
	Tue: 2,
	Wed: 3,
	Thu: 4,
	Fri: 5,
	Sat: 6,
};

function zonedDayAndMinutes(date: Date, timezone: string) {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: timezone,
		weekday: "short",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23",
	}).formatToParts(date);
	const value = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((part) => part.type === type)?.value ?? "0";

	return {
		weekday: WEEKDAY_INDEX[value("weekday")] ?? date.getDay(),
		minutes: Number(value("hour")) * 60 + Number(value("minute")),
	};
}

export function isScheduleActive(
	schedule: RecurringSchedule,
	now = new Date(),
): boolean {
	if (!schedule.enabled || schedule.startMinutes === schedule.endMinutes) {
		return false;
	}

	const { weekday, minutes } = zonedDayAndMinutes(now, schedule.timezone);
	if (schedule.startMinutes < schedule.endMinutes) {
		return (
			schedule.weekdays.includes(weekday) &&
			minutes >= schedule.startMinutes &&
			minutes < schedule.endMinutes
		);
	}

	if (minutes >= schedule.startMinutes) {
		return schedule.weekdays.includes(weekday);
	}

	const previousDay = (weekday + 6) % 7;
	return (
		minutes < schedule.endMinutes && schedule.weekdays.includes(previousDay)
	);
}

export function getBlockingReason(
	state: ExtensionState,
	now = new Date(),
): BlockingReason {
	if (!state.blockerEnabled) return null;
	if (state.session && state.session.endsAt > now.getTime()) return "session";
	if (state.schedule.enabled) {
		return isScheduleActive(state.schedule, now) ? "schedule" : null;
	}
	return "always";
}

export function minutesToTime(minutes: number): string {
	const hours = Math.floor(minutes / 60)
		.toString()
		.padStart(2, "0");
	const mins = (minutes % 60).toString().padStart(2, "0");
	return `${hours}:${mins}`;
}

export function timeToMinutes(value: string): number {
	const [hours, minutes] = value.split(":").map(Number);
	return hours * 60 + minutes;
}
