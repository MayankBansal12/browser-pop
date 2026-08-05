import type { BlockMessage, ExtensionState } from "./types";

export const DEFAULT_QUOTE_TEXTS = [
	"The magic you are looking for is in the work you are avoiding.",
	"Do less, but do it better.",
	"Where your focus goes, your progress grows.",
	"A small step now is worth more than a perfect plan later.",
	"Your attention is precious. Spend it on what matters.",
	"The task gets lighter the moment you begin.",
	"Make the next ten minutes count.",
	"Discipline is remembering what you want.",
	"You do not need more time. You need a clear next move.",
	"Return to the work your future self will thank you for.",
] as const;

export function createDefaultMessages(): BlockMessage[] {
	return DEFAULT_QUOTE_TEXTS.map((text, index) => ({
		id: `default-${index + 1}`,
		text,
		enabled: true,
		originallyDefault: true,
	}));
}

export function createDefaultState(): ExtensionState {
	return {
		storageVersion: 2,
		blockerEnabled: true,
		sites: [],
		schedule: {
			enabled: false,
			weekdays: [1, 2, 3, 4, 5],
			startMinutes: 9 * 60,
			endMinutes: 17 * 60,
			timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
		},
		session: null,
		messages: createDefaultMessages(),
	};
}
