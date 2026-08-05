import { describe, expect, it } from "vitest";
import {
	applyRulePatch,
	canRebaseRules,
	createRulePatch,
	type SyncedRule,
} from "./rule-merge";

const rule = (hostname: string, enabled = true): SyncedRule => ({
	hostname,
	enabled,
	createdAt: 1,
});

describe("block-rule conflict merging", () => {
	it("rebases local additions and deletions over unrelated remote edits", () => {
		const base = [rule("remove.test"), rule("unchanged.test")];
		const local = [rule("local.test"), rule("unchanged.test")];
		const remote = [
			rule("remove.test"),
			rule("remote.test"),
			rule("unchanged.test"),
		];
		const merged = applyRulePatch(remote, createRulePatch(base, local));
		expect(merged.map((item) => item.hostname)).toEqual([
			"local.test",
			"remote.test",
			"unchanged.test",
		]);
	});

	it("keeps the local intent when the same rule was deleted remotely", () => {
		const base = [rule("shared.test")];
		const local = [rule("shared.test", false)];
		const remote: SyncedRule[] = [];
		const merged = applyRulePatch(remote, createRulePatch(base, local));
		expect(merged).toEqual(local);
	});

	it("refuses an ambiguous legacy conflict without a base snapshot", () => {
		expect(canRebaseRules(undefined, 3, 4)).toBe(false);
		expect(canRebaseRules(undefined, 4, 4)).toBe(true);
		expect(canRebaseRules([], 3, 4)).toBe(true);
	});
});
