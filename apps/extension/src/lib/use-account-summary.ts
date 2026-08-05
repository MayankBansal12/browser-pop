import { api } from "@browser-pop/backend/convex/_generated/api";
import type { Id } from "@browser-pop/backend/convex/_generated/dataModel";
import { ConvexHttpClient } from "convex/browser";
import { useCallback, useEffect, useState } from "react";
import { ACCOUNT_KEY, type ExtensionAccount } from "./account";
import { syncActivityOutbox } from "./activity-sync";
import { browserApi } from "./browser";

type TodaySummary = Awaited<ReturnType<ConvexHttpClient["query"]>> & {
	uniqueAttentionMs: number;
	sites: { key: string; durationMs: number }[];
};

export function useAccountSummary() {
	const [account, setAccount] = useState<ExtensionAccount | null>(null);
	const [summary, setSummary] = useState<TodaySummary | null>(null);
	const [status, setStatus] = useState<"loading" | "ready" | "offline">(
		"loading",
	);

	const refresh = useCallback(async () => {
		if (!browserApi) return;
		const stored = await browserApi.storage.local.get(ACCOUNT_KEY);
		const nextAccount = stored[ACCOUNT_KEY] as ExtensionAccount | undefined;
		setAccount(nextAccount ?? null);
		if (!nextAccount) {
			setSummary(null);
			setStatus("ready");
			return;
		}
		try {
			await syncActivityOutbox();
			const now = new Date();
			const start = new Date(
				now.getFullYear(),
				now.getMonth(),
				now.getDate(),
			).getTime();
			const client = new ConvexHttpClient(nextAccount.convexUrl);
			const result = await client.query(api.activity.summaryForDevice, {
				deviceId: nextAccount.deviceId as Id<"devices">,
				deviceCredential: nextAccount.deviceCredential,
				start,
				end: Date.now(),
			});
			setSummary(result as TodaySummary);
			setStatus("ready");
		} catch {
			setStatus("offline");
		}
	}, []);

	useEffect(() => {
		void refresh();
		const interval = window.setInterval(() => void refresh(), 60_000);
		return () => window.clearInterval(interval);
	}, [refresh]);

	return { account, summary, status, refresh };
}
