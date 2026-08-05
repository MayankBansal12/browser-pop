import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const RETENTION_USER_PAGE_SIZE = 50;
const RETENTION_DELETE_BATCH_SIZE = 250;

export const enforce = internalMutation({
	args: {},
	handler: async (ctx) => {
		await ctx.scheduler.runAfter(0, internal.retention.processPreferencePage, {
			cursor: null,
			runAt: Date.now(),
		});
	},
});

export const processPreferencePage = internalMutation({
	args: { cursor: v.union(v.string(), v.null()), runAt: v.number() },
	handler: async (ctx, { cursor, runAt }) => {
		const result = await ctx.db.query("preferences").paginate({
			cursor,
			numItems: RETENTION_USER_PAGE_SIZE,
			maximumRowsRead: RETENTION_USER_PAGE_SIZE,
		});
		for (const preference of result.page) {
			if (!preference.dataRetentionDays) continue;
			await ctx.scheduler.runAfter(0, internal.retention.deleteExpiredBatch, {
				userId: preference.userId,
				cutoff: runAt - preference.dataRetentionDays * 86_400_000,
			});
		}
		if (!result.isDone) {
			await ctx.scheduler.runAfter(
				0,
				internal.retention.processPreferencePage,
				{ cursor: result.continueCursor, runAt },
			);
		}
		return { usersProcessed: result.page.length, complete: result.isDone };
	},
});

export const deleteExpiredBatch = internalMutation({
	args: { userId: v.id("users"), cutoff: v.number() },
	handler: async (ctx, { userId, cutoff }) => {
		const expired = await ctx.db
			.query("activityIntervals")
			.withIndex("by_user_start", (q) =>
				q.eq("userId", userId).lt("startedAt", cutoff),
			)
			.take(RETENTION_DELETE_BATCH_SIZE);
		await Promise.all(expired.map((interval) => ctx.db.delete(interval._id)));
		if (expired.length === RETENTION_DELETE_BATCH_SIZE) {
			await ctx.scheduler.runAfter(0, internal.retention.deleteExpiredBatch, {
				userId,
				cutoff,
			});
		}
		return { deleted: expired.length };
	},
});
