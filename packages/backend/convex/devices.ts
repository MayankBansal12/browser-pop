import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { ensureUser, requireOwnedDevice, requireUser } from "./lib/auth";

const deviceType = v.union(
	v.literal("desktop"),
	v.literal("tablet"),
	v.literal("mobile"),
	v.literal("unknown"),
);

export const register = mutation({
	args: {
		installId: v.string(),
		name: v.string(),
		browser: v.string(),
		platform: v.string(),
		deviceType,
	},
	handler: async (ctx, args) => {
		const userId = await ensureUser(ctx);
		const now = Date.now();
		const existing = await ctx.db
			.query("devices")
			.withIndex("by_user_install", (q) =>
				q.eq("userId", userId).eq("installId", args.installId),
			)
			.unique();
		if (existing) {
			await ctx.db.patch(existing._id, {
				name: args.name.trim().slice(0, 80) || existing.name,
				browser: args.browser,
				platform: args.platform,
				deviceType: args.deviceType,
				lastSeenAt: now,
				revokedAt: undefined,
			});
			return existing._id;
		}
		return ctx.db.insert("devices", {
			userId,
			installId: args.installId,
			name: args.name.trim().slice(0, 80) || "Browser",
			browser: args.browser,
			platform: args.platform,
			deviceType: args.deviceType,
			createdAt: now,
			lastSeenAt: now,
		});
	},
});

export const list = query({
	args: {},
	handler: async (ctx) => {
		const user = await requireUser(ctx);
		return ctx.db
			.query("devices")
			.withIndex("by_user", (q) => q.eq("userId", user._id))
			.filter((q) => q.eq(q.field("revokedAt"), undefined))
			.collect();
	},
});

export const rename = mutation({
	args: { deviceId: v.id("devices"), name: v.string() },
	handler: async (ctx, { deviceId, name }) => {
		const user = await requireUser(ctx);
		await requireOwnedDevice(ctx, user._id, deviceId);
		const nextName = name.trim().slice(0, 80);
		if (!nextName) throw new Error("Device name is required");
		await ctx.db.patch(deviceId, { name: nextName });
	},
});

export const revoke = mutation({
	args: { deviceId: v.id("devices") },
	handler: async (ctx, { deviceId }) => {
		const user = await requireUser(ctx);
		await requireOwnedDevice(ctx, user._id, deviceId);
		const now = Date.now();
		await ctx.db.patch(deviceId, { revokedAt: now });
		const credentials = await ctx.db
			.query("deviceCredentials")
			.withIndex("by_device", (q) => q.eq("deviceId", deviceId))
			.collect();
		await Promise.all(
			credentials.map((credential) =>
				ctx.db.patch(credential._id, { revokedAt: now }),
			),
		);
	},
});
