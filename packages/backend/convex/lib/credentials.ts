import type { GenericMutationCtx, GenericQueryCtx } from "convex/server";
import type { DataModel, Id } from "../_generated/dataModel";

type Ctx = GenericQueryCtx<DataModel> | GenericMutationCtx<DataModel>;

export async function hashCredential(secret: string): Promise<string> {
	const bytes = new TextEncoder().encode(secret);
	const digest = await crypto.subtle.digest("SHA-256", bytes);
	return Array.from(new Uint8Array(digest), (byte) =>
		byte.toString(16).padStart(2, "0"),
	).join("");
}

export async function requireDeviceCredential(
	ctx: Ctx,
	deviceId: Id<"devices">,
	secret: string,
) {
	if (secret.length < 32) throw new Error("Invalid device credential");
	const tokenHash = await hashCredential(secret);
	const credential = await ctx.db
		.query("deviceCredentials")
		.withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
		.unique();
	if (!credential || credential.deviceId !== deviceId || credential.revokedAt) {
		throw new Error("Invalid device credential");
	}
	const device = await ctx.db.get(deviceId);
	if (!device || device.revokedAt || device.userId !== credential.userId) {
		throw new Error("Device has been revoked");
	}
	const user = await ctx.db.get(device.userId);
	if (!user || user.deletionRequestedAt) {
		throw new Error("Account is unavailable");
	}
	return { credential, device };
}
