import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";

export const get = query({
	args: {},
	handler: async (ctx) => {
		const user = await requireUser(ctx);
		const [preferences, exclusions] = await Promise.all([
			ctx.db
				.query("preferences")
				.withIndex("by_user", (q) => q.eq("userId", user._id))
				.unique(),
			ctx.db
				.query("trackingExclusions")
				.withIndex("by_user", (q) => q.eq("userId", user._id))
				.collect(),
		]);
		return {
			idleThresholdSeconds: preferences?.idleThresholdSeconds ?? 300,
			focusIslandHidden: preferences?.focusIslandHidden ?? false,
			timezone: preferences?.timezone ?? user.timezone,
			dataRetentionDays: preferences?.dataRetentionDays,
			exclusions: exclusions.map((item) => item.hostname).sort(),
		};
	},
});

export const update = mutation({
	args: {
		idleThresholdSeconds: v.number(),
		focusIslandHidden: v.boolean(),
		dataRetentionDays: v.optional(v.number()),
		exclusions: v.array(v.string()),
	},
	handler: async (ctx, args) => {
		const user = await requireUser(ctx);
		if (![60, 300, 600, 900].includes(args.idleThresholdSeconds)) {
			throw new Error("Invalid idle threshold");
		}
		if (args.exclusions.length > 500) throw new Error("Too many exclusions");
		const unique = [
			...new Set(args.exclusions.map((item) => item.toLowerCase().trim())),
		];
		for (const hostname of unique) {
			if (!/^(?!-)[a-z0-9-]+(?:\.[a-z0-9-]+)*(?<!-)$/.test(hostname)) {
				throw new Error(`Invalid hostname: ${hostname}`);
			}
		}
		const now = Date.now();
		const preferences = await ctx.db
			.query("preferences")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.unique();
		const fields = {
			idleThresholdSeconds: args.idleThresholdSeconds,
			focusIslandHidden: args.focusIslandHidden,
			dataRetentionDays: args.dataRetentionDays,
			updatedAt: now,
		};
		if (preferences) await ctx.db.patch(preferences._id, fields);
		else {
			await ctx.db.insert("preferences", {
				userId: user._id,
				timezone: user.timezone,
				...fields,
			});
		}
		const old = await ctx.db
			.query("trackingExclusions")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.collect();
		await Promise.all(old.map((item) => ctx.db.delete(item._id)));
		await Promise.all(
			unique.map((hostname) =>
				ctx.db.insert("trackingExclusions", {
					userId: user._id,
					hostname,
					createdAt: now,
				}),
			),
		);
	},
});
