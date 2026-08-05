export type SyncedRule = {
	hostname: string;
	enabled: boolean;
	createdAt: number;
};

export type RulePatch = Map<string, SyncedRule | null>;

export function canRebaseRules(
	base: SyncedRule[] | undefined,
	localRevision: number,
	remoteRevision: number,
) {
	return base !== undefined || localRevision === remoteRevision;
}

function sameRule(left?: SyncedRule, right?: SyncedRule) {
	return (
		left?.hostname === right?.hostname &&
		left?.enabled === right?.enabled &&
		left?.createdAt === right?.createdAt
	);
}

export function createRulePatch(
	base: SyncedRule[],
	local: SyncedRule[],
): RulePatch {
	const patch: RulePatch = new Map();
	const localByHostname = new Map(local.map((rule) => [rule.hostname, rule]));
	const baseByHostname = new Map(base.map((rule) => [rule.hostname, rule]));
	for (const hostname of new Set([
		...baseByHostname.keys(),
		...localByHostname.keys(),
	])) {
		const previous = baseByHostname.get(hostname);
		const current = localByHostname.get(hostname);
		if (!sameRule(previous, current)) patch.set(hostname, current ?? null);
	}
	return patch;
}

export function applyRulePatch(
	remote: SyncedRule[],
	patch: RulePatch,
): SyncedRule[] {
	const merged = new Map(remote.map((rule) => [rule.hostname, rule]));
	for (const [hostname, rule] of patch) {
		if (rule) merged.set(hostname, rule);
		else merged.delete(hostname);
	}
	return [...merged.values()].sort((left, right) =>
		left.hostname.localeCompare(right.hostname),
	);
}
