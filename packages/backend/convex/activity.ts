import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { requireDeviceCredential } from "./lib/credentials";
import { summarizeIntervals } from "./lib/intervals";

const interval = v.object({
	eventId: v.string(),
	hostname: v.optional(v.string()),
	kind: v.union(v.literal("active"), v.literal("media"), v.literal("idle")),
	startedAt: v.number(),
	endedAt: v.number(),
	durationMs: v.number(),
});

function validHostname(hostname: string) {
	return (
		hostname.length <= 253 &&
		/^(?=.{1,253}$)(?!-)[a-z0-9-]+(?:\.[a-z0-9-]+)*(?<!-)$/.test(hostname)
	);
}

export const ingest = mutation({
	args: {
		deviceId: v.id("devices"),
		deviceCredential: v.string(),
		batchId: v.string(),
		intervals: v.array(interval),
	},
	handler: async (ctx, args) => {
		const { credential, device } = await requireDeviceCredential(
			ctx,
			args.deviceId,
			args.deviceCredential,
		);
		if (args.intervals.length > 100) throw new Error("Batch is too large");
		const previousBatch = await ctx.db
			.query("uploadBatches")
			.withIndex("by_device_batch", (q) =>
				q.eq("deviceId", args.deviceId).eq("batchId", args.batchId),
			)
			.unique();
		if (previousBatch) return { accepted: 0, duplicateBatch: true };

		let accepted = 0;
		const now = Date.now();
		for (const item of args.intervals) {
			const actualDuration = item.endedAt - item.startedAt;
			const maximumDuration = item.kind === "idle" ? 7 * 86_400_000 : 180_000;
			if (
				actualDuration <= 0 ||
				actualDuration > maximumDuration ||
				item.durationMs !== actualDuration ||
				item.eventId.length < 8 ||
				item.eventId.length > 100 ||
				item.startedAt > now + 5 * 60_000 ||
				item.endedAt < now - 366 * 86_400_000 ||
				(item.kind !== "idle" &&
					(!item.hostname || !validHostname(item.hostname))) ||
				(item.kind === "idle" && item.hostname)
			) {
				throw new Error("Invalid activity interval");
			}
			const duplicate = await ctx.db
				.query("activityIntervals")
				.withIndex("by_device_event", (q) =>
					q.eq("deviceId", args.deviceId).eq("eventId", item.eventId),
				)
				.unique();
			if (duplicate) continue;
			await ctx.db.insert("activityIntervals", {
				userId: device.userId,
				deviceId: args.deviceId,
				...item,
				createdAt: Date.now(),
			});
			accepted += 1;
		}
		await ctx.db.insert("uploadBatches", {
			userId: device.userId,
			deviceId: args.deviceId,
			batchId: args.batchId,
			intervalCount: accepted,
			createdAt: now,
		});
		await ctx.db.patch(args.deviceId, { lastSeenAt: now });
		await ctx.db.patch(credential._id, { lastUsedAt: now });
		return { accepted, duplicateBatch: false };
	},
});

export const summary = query({
	args: { start: v.number(), end: v.number() },
	handler: async (ctx, { start, end }) => {
		const user = await requireUser(ctx);
		if (end <= start || end - start > 366 * 86_400_000) {
			throw new Error("Invalid report range");
		}
		const rows = await ctx.db
			.query("activityIntervals")
			.withIndex("by_user_start", (q) =>
				q
					.eq("userId", user._id)
					.gte("startedAt", start - 180_000)
					.lt("startedAt", end),
			)
			.collect();
		return summarizeIntervals(
			rows.map((row) => ({
				deviceId: row.deviceId,
				hostname: row.hostname,
				kind: row.kind,
				startedAt: row.startedAt,
				endedAt: row.endedAt,
			})),
			start,
			end,
		);
	},
});

export const summaryForDevice = query({
	args: {
		deviceId: v.id("devices"),
		deviceCredential: v.string(),
		start: v.number(),
		end: v.number(),
	},
	handler: async (ctx, { deviceId, deviceCredential, start, end }) => {
		const { device } = await requireDeviceCredential(
			ctx,
			deviceId,
			deviceCredential,
		);
		if (end <= start || end - start > 31 * 86_400_000) {
			throw new Error("Invalid report range");
		}
		const rows = await ctx.db
			.query("activityIntervals")
			.withIndex("by_user_start", (q) =>
				q
					.eq("userId", device.userId)
					.gte("startedAt", start - 180_000)
					.lt("startedAt", end),
			)
			.collect();
		return summarizeIntervals(
			rows.map((row) => ({
				deviceId: row.deviceId,
				hostname: row.hostname,
				kind: row.kind,
				startedAt: row.startedAt,
				endedAt: row.endedAt,
			})),
			start,
			end,
		);
	},
});
