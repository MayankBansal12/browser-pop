import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const intervalKind = v.union(
	v.literal("active"),
	v.literal("media"),
	v.literal("idle"),
);

export default defineSchema({
	users: defineTable({
		tokenIdentifier: v.string(),
		email: v.optional(v.string()),
		name: v.optional(v.string()),
		imageUrl: v.optional(v.string()),
		timezone: v.string(),
		createdAt: v.number(),
		updatedAt: v.number(),
		deletionRequestedAt: v.optional(v.number()),
	})
		.index("by_token", ["tokenIdentifier"])
		.index("by_email", ["email"]),

	devices: defineTable({
		userId: v.id("users"),
		installId: v.string(),
		name: v.string(),
		browser: v.string(),
		platform: v.string(),
		deviceType: v.union(
			v.literal("desktop"),
			v.literal("tablet"),
			v.literal("mobile"),
			v.literal("unknown"),
		),
		createdAt: v.number(),
		lastSeenAt: v.number(),
		revokedAt: v.optional(v.number()),
	})
		.index("by_user", ["userId"])
		.index("by_user_install", ["userId", "installId"]),

	deviceCredentials: defineTable({
		userId: v.id("users"),
		deviceId: v.id("devices"),
		tokenHash: v.string(),
		createdAt: v.number(),
		lastUsedAt: v.number(),
		revokedAt: v.optional(v.number()),
	})
		.index("by_token_hash", ["tokenHash"])
		.index("by_device", ["deviceId"])
		.index("by_user", ["userId"]),

	pairingCodes: defineTable({
		userId: v.id("users"),
		codeHash: v.string(),
		expiresAt: v.number(),
		createdAt: v.number(),
		consumedAt: v.optional(v.number()),
	})
		.index("by_code_hash", ["codeHash"])
		.index("by_user", ["userId"]),

	activityIntervals: defineTable({
		userId: v.id("users"),
		deviceId: v.id("devices"),
		eventId: v.string(),
		hostname: v.optional(v.string()),
		kind: intervalKind,
		startedAt: v.number(),
		endedAt: v.number(),
		durationMs: v.number(),
		createdAt: v.number(),
	})
		.index("by_user_start", ["userId", "startedAt"])
		.index("by_device_start", ["deviceId", "startedAt"])
		.index("by_user_hostname_start", ["userId", "hostname", "startedAt"])
		.index("by_device_event", ["deviceId", "eventId"]),

	uploadBatches: defineTable({
		userId: v.id("users"),
		deviceId: v.id("devices"),
		batchId: v.string(),
		intervalCount: v.number(),
		createdAt: v.number(),
	})
		.index("by_device_batch", ["deviceId", "batchId"])
		.index("by_user_created", ["userId", "createdAt"]),

	focusSessions: defineTable({
		userId: v.id("users"),
		startedByDeviceId: v.id("devices"),
		task: v.optional(v.string()),
		startedAt: v.number(),
		endsAt: v.number(),
		endedAt: v.optional(v.number()),
		status: v.union(
			v.literal("active"),
			v.literal("completed"),
			v.literal("cancelled"),
		),
		version: v.number(),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_user_status", ["userId", "status"])
		.index("by_user_start", ["userId", "startedAt"]),

	blockRules: defineTable({
		userId: v.id("users"),
		hostname: v.string(),
		enabled: v.boolean(),
		createdAt: v.number(),
		updatedAt: v.number(),
	})
		.index("by_user", ["userId"])
		.index("by_user_hostname", ["userId", "hostname"]),

	preferences: defineTable({
		userId: v.id("users"),
		idleThresholdSeconds: v.number(),
		focusIslandHidden: v.boolean(),
		timezone: v.string(),
		dataRetentionDays: v.optional(v.number()),
		updatedAt: v.number(),
	}).index("by_user", ["userId"]),

	syncMetadata: defineTable({
		userId: v.id("users"),
		blockRulesRevision: v.number(),
		updatedAt: v.number(),
	}).index("by_user", ["userId"]),

	trackingExclusions: defineTable({
		userId: v.id("users"),
		hostname: v.string(),
		createdAt: v.number(),
	}).index("by_user", ["userId"]),
});
