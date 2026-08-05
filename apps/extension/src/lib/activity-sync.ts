import { api } from "@browser-pop/backend/convex/_generated/api";
import type { Id } from "@browser-pop/backend/convex/_generated/dataModel";
import { ConvexHttpClient } from "convex/browser";
import { ACCOUNT_KEY, type ExtensionAccount } from "./account";
import { requireBrowserApi } from "./browser";
import { acknowledgeOutbox, loadOutbox } from "./tracking-storage";

export async function syncActivityOutbox(): Promise<
	"synced" | "empty" | "signed-out" | "offline"
> {
	const browser = requireBrowserApi();
	const stored = await browser.storage.local.get(ACCOUNT_KEY);
	const account = stored[ACCOUNT_KEY] as ExtensionAccount | undefined;
	if (!account?.convexUrl || !account.deviceCredential || !account.deviceId) {
		return "signed-out";
	}
	const intervals = (await loadOutbox()).slice(0, 100);
	if (intervals.length === 0) return "empty";
	try {
		const client = new ConvexHttpClient(account.convexUrl);
		await client.mutation(api.activity.ingest, {
			deviceId: account.deviceId as Id<"devices">,
			deviceCredential: account.deviceCredential,
			batchId: crypto.randomUUID(),
			intervals,
		});
		await acknowledgeOutbox(intervals.map((interval) => interval.eventId));
		return "synced";
	} catch (error) {
		console.warn("BrowserPop activity sync deferred", error);
		return "offline";
	}
}
