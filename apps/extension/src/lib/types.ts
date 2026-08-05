export type SiteRule = {
	id: string;
	hostname: string;
	enabled: boolean;
	includeSubdomains: true;
	createdAt: number;
};

export type RecurringSchedule = {
	enabled: boolean;
	weekdays: number[];
	startMinutes: number;
	endMinutes: number;
	timezone: string;
};

export type FocusSession = {
	endsAt: number;
	startedAt?: number;
	task?: string;
};

export type BlockMessage = {
	id: string;
	text: string;
	enabled: boolean;
	originallyDefault: boolean;
};

export type ExtensionState = {
	storageVersion: 2;
	blockerEnabled: boolean;
	sites: SiteRule[];
	schedule: RecurringSchedule;
	session: FocusSession | null;
	messages: BlockMessage[];
};

export type BlockingReason = "session" | "schedule" | "always" | null;
