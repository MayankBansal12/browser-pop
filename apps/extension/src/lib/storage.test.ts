import { describe, expect, it } from "vitest";
import { migrateStoredState } from "./storage";

describe("extension state migration", () => {
	it("upgrades the local-only v1 state without losing focus or block rules", () => {
		const migrated = migrateStoredState({
			storageVersion: 1,
			blockerEnabled: false,
			sites: [
				{
					id: "old-site",
					hostname: "docs.google.com",
					enabled: true,
					includeSubdomains: true,
					createdAt: 1,
				},
			],
			session: { startedAt: 10, endsAt: 1_000, task: "Write" },
		});
		expect(migrated.storageVersion).toBe(2);
		expect(migrated.blockerEnabled).toBe(false);
		expect(migrated.sites[0].hostname).toBe("docs.google.com");
		expect(migrated.session?.task).toBe("Write");
	});
});
