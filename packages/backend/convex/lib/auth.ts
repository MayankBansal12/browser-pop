import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";
import type { DataModel, Id } from "../_generated/dataModel";

type ReadCtx = GenericQueryCtx<DataModel>;
type WriteCtx = GenericMutationCtx<DataModel>;

export async function requireIdentity(ctx: ReadCtx | WriteCtx) {
	const identity = await ctx.auth.getUserIdentity();
	if (!identity) throw new Error("Authentication required");
	return identity;
}

export async function requireUser(ctx: ReadCtx | WriteCtx) {
	const identity = await requireIdentity(ctx);
	const user = await ctx.db
		.query("users")
		.withIndex("by_token", (q) =>
			q.eq("tokenIdentifier", identity.tokenIdentifier),
		)
		.unique();
	if (!user) throw new Error("Account has not been initialized");
	if (user.deletionRequestedAt)
		throw new Error("Account deletion is in progress");
	return user;
}

export async function ensureUser(ctx: WriteCtx): Promise<Id<"users">> {
	const identity = await requireIdentity(ctx);
	const existing = await ctx.db
		.query("users")
		.withIndex("by_token", (q) =>
			q.eq("tokenIdentifier", identity.tokenIdentifier),
		)
		.unique();
	const now = Date.now();
	if (existing) {
		if (existing.deletionRequestedAt) {
			throw new Error("Account deletion is in progress");
		}
		await ctx.db.patch(existing._id, {
			email: identity.email,
			name: identity.name,
			imageUrl: identity.pictureUrl,
			updatedAt: now,
		});
		return existing._id;
	}
	return ctx.db.insert("users", {
		tokenIdentifier: identity.tokenIdentifier,
		email: identity.email,
		name: identity.name,
		imageUrl: identity.pictureUrl,
		timezone: "UTC",
		createdAt: now,
		updatedAt: now,
	});
}

export async function requireOwnedDevice(
	ctx: ReadCtx | WriteCtx,
	userId: Id<"users">,
	deviceId: Id<"devices">,
) {
	const device = await ctx.db.get(deviceId);
	if (!device || device.userId !== userId || device.revokedAt) {
		throw new Error("Device not found");
	}
	return device;
}
