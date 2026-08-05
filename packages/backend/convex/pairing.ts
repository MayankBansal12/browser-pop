import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { ensureUser } from "./lib/auth";
import { hashCredential } from "./lib/credentials";
import { isAllowedExtensionRedirect } from "./lib/extensionRedirect";

function requireAllowedExtensionRedirect(redirectUri: string) {
	if (
		!isAllowedExtensionRedirect(
			redirectUri,
			process.env.BROWSERPOP_EXTENSION_REDIRECT_URLS ?? "",
		)
	) {
		throw new Error("Extension callback is not allowed");
	}
}

export const create = mutation({
	args: { secret: v.string(), redirectUri: v.string() },
	handler: async (ctx, { secret, redirectUri }) => {
		if (secret.length < 32) throw new Error("Pairing secret is too short");
		requireAllowedExtensionRedirect(redirectUri);
		const userId = await ensureUser(ctx);
		const now = Date.now();
		const existing = await ctx.db
			.query("pairingCodes")
			.withIndex("by_user", (q) => q.eq("userId", userId))
			.collect();
		await Promise.all(
			existing
				.filter((code) => !code.consumedAt)
				.map((code) => ctx.db.patch(code._id, { consumedAt: now })),
		);
		await ctx.db.insert("pairingCodes", {
			userId,
			codeHash: await hashCredential(secret),
			expiresAt: now + 5 * 60_000,
			createdAt: now,
		});
		return { expiresAt: now + 5 * 60_000 };
	},
});

export const exchange = mutation({
	args: {
		secret: v.string(),
		deviceCredential: v.string(),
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
	},
	handler: async (ctx, args) => {
		if (args.deviceCredential.length < 32) {
			throw new Error("Device credential is too short");
		}
		const now = Date.now();
		const codeHash = await hashCredential(args.secret);
		const code = await ctx.db
			.query("pairingCodes")
			.withIndex("by_code_hash", (q) => q.eq("codeHash", codeHash))
			.unique();
		if (!code || code.consumedAt || code.expiresAt < now) {
			throw new Error("Pairing link has expired");
		}
		const pairingUser = await ctx.db.get(code.userId);
		if (!pairingUser || pairingUser.deletionRequestedAt) {
			throw new Error("Account is unavailable");
		}
		await ctx.db.patch(code._id, { consumedAt: now });
		const existing = await ctx.db
			.query("devices")
			.withIndex("by_user_install", (q) =>
				q.eq("userId", code.userId).eq("installId", args.installId),
			)
			.unique();
		const deviceId = existing
			? existing._id
			: await ctx.db.insert("devices", {
					userId: code.userId,
					installId: args.installId,
					name: args.name.trim().slice(0, 80) || "Browser",
					browser: args.browser,
					platform: args.platform,
					deviceType: args.deviceType,
					createdAt: now,
					lastSeenAt: now,
				});
		if (existing) {
			await ctx.db.patch(existing._id, {
				name: args.name.trim().slice(0, 80) || existing.name,
				browser: args.browser,
				platform: args.platform,
				deviceType: args.deviceType,
				lastSeenAt: now,
				revokedAt: undefined,
			});
		}
		const oldCredentials = await ctx.db
			.query("deviceCredentials")
			.withIndex("by_device", (q) => q.eq("deviceId", deviceId))
			.collect();
		await Promise.all(
			oldCredentials
				.filter((credential) => !credential.revokedAt)
				.map((credential) => ctx.db.patch(credential._id, { revokedAt: now })),
		);
		await ctx.db.insert("deviceCredentials", {
			userId: code.userId,
			deviceId,
			tokenHash: await hashCredential(args.deviceCredential),
			createdAt: now,
			lastUsedAt: now,
		});
		return {
			deviceId,
			email: pairingUser.email,
			name: pairingUser.name,
		};
	},
});
