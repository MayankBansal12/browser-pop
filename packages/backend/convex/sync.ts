import type { GenericQueryCtx } from "convex/server";
import { v } from "convex/values";
import type { DataModel, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireDeviceCredential } from "./lib/credentials";

const credentials = {
	deviceId: v.id("devices"),
	deviceCredential: v.string(),
};

async function configuration(
	ctx: GenericQueryCtx<DataModel>,
	userId: Id<"users">,
) {
	const [rules, activeSessions, preferences, metadata, exclusions] =
		await Promise.all([
			ctx.db
				.query("blockRules")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.collect(),
			ctx.db
				.query("focusSessions")
				.withIndex("by_user_status", (q) =>
					q.eq("userId", userId).eq("status", "active"),
				)
				.collect(),
			ctx.db
				.query("preferences")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.unique(),
			ctx.db
				.query("syncMetadata")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.unique(),
			ctx.db
				.query("trackingExclusions")
				.withIndex("by_user", (q) => q.eq("userId", userId))
				.collect(),
		]);
	const now = Date.now();
	const active = activeSessions
		.filter((session) => session.endsAt > now)
		.sort((a, b) => b.updatedAt - a.updatedAt)[0];
	return {
		blockRules: rules.map((rule) => ({
			hostname: rule.hostname,
			enabled: rule.enabled,
			createdAt: rule.createdAt,
		})),
		blockRulesRevision: metadata?.blockRulesRevision ?? 0,
		focusSession: active
			? {
					startedAt: active.startedAt,
					endsAt: active.endsAt,
					task: active.task,
				}
			: null,
		preferences: preferences
			? {
					idleThresholdSeconds: preferences.idleThresholdSeconds,
					focusIslandHidden: preferences.focusIslandHidden,
					timezone: preferences.timezone,
				}
			: null,
		trackingExclusions: exclusions.map((item) => item.hostname),
	};
}

export const pull = query({
	args: credentials,
	handler: async (ctx, args) => {
		const { device } = await requireDeviceCredential(
			ctx,
			args.deviceId,
			args.deviceCredential,
		);
		return configuration(ctx, device.userId);
	},
});

export const pushBlockRules = mutation({
	args: {
		...credentials,
		baseRevision: v.number(),
		rules: v.array(
			v.object({
				hostname: v.string(),
				enabled: v.boolean(),
				createdAt: v.number(),
			}),
		),
	},
	handler: async (ctx, args) => {
		const { device } = await requireDeviceCredential(
			ctx,
			args.deviceId,
			args.deviceCredential,
		);
		if (args.rules.length > 1_000) throw new Error("Block list is too large");
		const metadata = await ctx.db
			.query("syncMetadata")
			.withIndex("by_user", (q) => q.eq("userId", device.userId))
			.unique();
		const serverRevision = metadata?.blockRulesRevision ?? 0;
		if (serverRevision !== args.baseRevision) {
			return { applied: false, revision: serverRevision };
		}
		const unique = new Map<string, (typeof args.rules)[number]>();
		for (const rule of args.rules) {
			const hostname = rule.hostname.toLowerCase().trim();
			if (!/^(?!-)[a-z0-9-]+(?:\.[a-z0-9-]+)*(?<!-)$/.test(hostname)) {
				throw new Error("Invalid block rule");
			}
			unique.set(hostname, { ...rule, hostname });
		}
		const oldRules = await ctx.db
			.query("blockRules")
			.withIndex("by_user", (q) => q.eq("userId", device.userId))
			.collect();
		await Promise.all(oldRules.map((rule) => ctx.db.delete(rule._id)));
		const now = Date.now();
		await Promise.all(
			[...unique.values()].map((rule) =>
				ctx.db.insert("blockRules", {
					userId: device.userId,
					...rule,
					updatedAt: now,
				}),
			),
		);
		const revision = serverRevision + 1;
		if (metadata) {
			await ctx.db.patch(metadata._id, {
				blockRulesRevision: revision,
				updatedAt: now,
			});
		} else {
			await ctx.db.insert("syncMetadata", {
				userId: device.userId,
				blockRulesRevision: revision,
				updatedAt: now,
			});
		}
		return { applied: true, revision };
	},
});

export const setFocusSession = mutation({
	args: {
		...credentials,
		session: v.union(
			v.null(),
			v.object({
				startedAt: v.number(),
				endsAt: v.number(),
				task: v.optional(v.string()),
			}),
		),
	},
	handler: async (ctx, args) => {
		const { device } = await requireDeviceCredential(
			ctx,
			args.deviceId,
			args.deviceCredential,
		);
		const active = await ctx.db
			.query("focusSessions")
			.withIndex("by_user_status", (q) =>
				q.eq("userId", device.userId).eq("status", "active"),
			)
			.collect();
		const now = Date.now();
		const same = args.session
			? active.find(
					(item) =>
						item.startedAt === args.session?.startedAt &&
						item.endsAt === args.session.endsAt,
				)
			: undefined;
		for (const item of active) {
			if (item._id === same?._id) continue;
			await ctx.db.patch(item._id, {
				status: item.endsAt <= now ? "completed" : "cancelled",
				endedAt: Math.min(now, item.endsAt),
				updatedAt: now,
				version: item.version + 1,
			});
		}
		if (!args.session || same) return same?._id ?? null;
		if (
			args.session.endsAt <= args.session.startedAt ||
			args.session.endsAt - args.session.startedAt > 24 * 60 * 60_000
		) {
			throw new Error("Invalid focus session");
		}
		return ctx.db.insert("focusSessions", {
			userId: device.userId,
			startedByDeviceId: device._id,
			task: args.session.task?.trim().slice(0, 120),
			startedAt: args.session.startedAt,
			endsAt: args.session.endsAt,
			status: args.session.endsAt <= now ? "completed" : "active",
			version: 1,
			createdAt: now,
			updatedAt: now,
		});
	},
});
