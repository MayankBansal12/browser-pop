import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { ensureUser, requireUser } from "./lib/auth";

const deletionPhase = v.union(
	v.literal("deviceCredentials"),
	v.literal("pairingCodes"),
	v.literal("activityIntervals"),
	v.literal("uploadBatches"),
	v.literal("focusSessions"),
	v.literal("blockRules"),
	v.literal("preferences"),
	v.literal("syncMetadata"),
	v.literal("trackingExclusions"),
	v.literal("devices"),
	v.literal("user"),
);

type DeletionPhase =
	| "deviceCredentials"
	| "pairingCodes"
	| "activityIntervals"
	| "uploadBatches"
	| "focusSessions"
	| "blockRules"
	| "preferences"
	| "syncMetadata"
	| "trackingExclusions"
	| "devices"
	| "user";

const nextDeletionPhase: Record<DeletionPhase, DeletionPhase> = {
	deviceCredentials: "pairingCodes",
	pairingCodes: "activityIntervals",
	activityIntervals: "uploadBatches",
	uploadBatches: "focusSessions",
	focusSessions: "blockRules",
	blockRules: "preferences",
	preferences: "syncMetadata",
	syncMetadata: "trackingExclusions",
	trackingExclusions: "devices",
	devices: "user",
	user: "user",
};

const DELETE_BATCH_SIZE = 200;

export const initialize = mutation({
	args: {},
	handler: async (ctx) => {
		const userId = await ensureUser(ctx);
		const user = await ctx.db.get(userId);
		if (!user) throw new Error("Could not initialize account");
		const preferences = await ctx.db
			.query("preferences")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.unique();
		if (!preferences) {
			await ctx.db.insert("preferences", {
				userId,
				idleThresholdSeconds: 300,
				focusIslandHidden: false,
				timezone: user.timezone,
				updatedAt: Date.now(),
			});
		}
		return user;
	},
});

export const current = query({
	args: {},
	handler: async (ctx) => {
		const identity = await ctx.auth.getUserIdentity();
		if (!identity) return null;
		const user = await ctx.db
			.query("users")
			.withIndex("by_token", (q) =>
				q.eq("tokenIdentifier", identity.tokenIdentifier),
			)
			.unique();
		return user?.deletionRequestedAt ? null : user;
	},
});

export const updateTimezone = mutation({
	args: { timezone: v.string() },
	handler: async (ctx, { timezone }) => {
		const user = await requireUser(ctx);
		try {
			new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
		} catch {
			throw new Error("Invalid timezone");
		}
		const now = Date.now();
		await ctx.db.patch(user._id, { timezone, updatedAt: now });
		const preferences = await ctx.db
			.query("preferences")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.unique();
		if (preferences)
			await ctx.db.patch(preferences._id, { timezone, updatedAt: now });
	},
});

export const exportData = query({
	args: {},
	handler: async (ctx) => {
		const user = await requireUser(ctx);
		const preferences = await ctx.db
			.query("preferences")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.unique();
		return {
			schemaVersion: 1,
			exportedAt: Date.now(),
			user,
			preferences,
		};
	},
});

const exportCollection = v.union(
	v.literal("devices"),
	v.literal("intervals"),
	v.literal("focusSessions"),
	v.literal("blockRules"),
	v.literal("exclusions"),
);

export const exportPage = query({
	args: {
		collection: exportCollection,
		cutoff: v.number(),
		paginationOpts: paginationOptsValidator,
	},
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		switch (args.collection) {
			case "devices":
				return ctx.db
					.query("devices")
					.withIndex("by_user", (q) => q.eq("userId", user._id))
					.filter((q) => q.lte(q.field("_creationTime"), args.cutoff))
					.paginate(args.paginationOpts);
			case "intervals":
				return ctx.db
					.query("activityIntervals")
					.withIndex("by_user_start", (q) => q.eq("userId", user._id))
					.filter((q) => q.lte(q.field("_creationTime"), args.cutoff))
					.paginate(args.paginationOpts);
			case "focusSessions":
				return ctx.db
					.query("focusSessions")
					.withIndex("by_user_start", (q) => q.eq("userId", user._id))
					.filter((q) => q.lte(q.field("_creationTime"), args.cutoff))
					.paginate(args.paginationOpts);
			case "blockRules":
				return ctx.db
					.query("blockRules")
					.withIndex("by_user", (q) => q.eq("userId", user._id))
					.filter((q) => q.lte(q.field("_creationTime"), args.cutoff))
					.paginate(args.paginationOpts);
			case "exclusions":
				return ctx.db
					.query("trackingExclusions")
					.withIndex("by_user", (q) => q.eq("userId", user._id))
					.filter((q) => q.lte(q.field("_creationTime"), args.cutoff))
					.paginate(args.paginationOpts);
		}
	},
});

export const remove = mutation({
	args: {},
	handler: async (ctx) => {
		const user = await requireUser(ctx);
		await ctx.db.patch(user._id, { deletionRequestedAt: Date.now() });
		await ctx.scheduler.runAfter(0, internal.accounts.cleanupDeletion, {
			userId: user._id,
			phase: "deviceCredentials",
		});
		return { scheduled: true };
	},
});

export const cleanupDeletion = internalMutation({
	args: { userId: v.id("users"), phase: deletionPhase },
	handler: async (ctx, { userId, phase }) => {
		const user = await ctx.db.get(userId);
		if (!user) return { complete: true };
		if (!user.deletionRequestedAt) return { complete: false };
		if (phase === "user") {
			await ctx.db.delete(userId);
			return { complete: true };
		}

		let deleted = 0;
		switch (phase) {
			case "deviceCredentials": {
				const rows = await ctx.db
					.query("deviceCredentials")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "pairingCodes": {
				const rows = await ctx.db
					.query("pairingCodes")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "activityIntervals": {
				const rows = await ctx.db
					.query("activityIntervals")
					.withIndex("by_user_start", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "uploadBatches": {
				const rows = await ctx.db
					.query("uploadBatches")
					.withIndex("by_user_created", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "focusSessions": {
				const rows = await ctx.db
					.query("focusSessions")
					.withIndex("by_user_start", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "blockRules": {
				const rows = await ctx.db
					.query("blockRules")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "preferences": {
				const rows = await ctx.db
					.query("preferences")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "syncMetadata": {
				const rows = await ctx.db
					.query("syncMetadata")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "trackingExclusions": {
				const rows = await ctx.db
					.query("trackingExclusions")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
			case "devices": {
				const rows = await ctx.db
					.query("devices")
					.withIndex("by_user", (q) => q.eq("userId", userId))
					.take(DELETE_BATCH_SIZE);
				await Promise.all(rows.map((row) => ctx.db.delete(row._id)));
				deleted = rows.length;
				break;
			}
		}

		await ctx.scheduler.runAfter(0, internal.accounts.cleanupDeletion, {
			userId,
			phase: deleted === DELETE_BATCH_SIZE ? phase : nextDeletionPhase[phase],
		});
		return { complete: false };
	},
});
