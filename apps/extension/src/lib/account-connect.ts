import { api } from "@browser-pop/backend/convex/_generated/api";
import { ConvexHttpClient } from "convex/browser";
import { ACCOUNT_KEY, type ExtensionAccount } from "./account";
import { requireBrowserApi } from "./browser";

const INSTALL_ID_KEY = "browserPopInstallId";

function randomSecret() {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
}

function browserName() {
	const agent = navigator.userAgent;
	if (agent.includes("Firefox/")) return "Firefox";
	if (agent.includes("Edg/")) return "Edge";
	if (agent.includes("Brave/")) return "Brave";
	return "Chromium";
}

export async function connectExtensionAccount(): Promise<ExtensionAccount> {
	const browser = requireBrowserApi();
	let mayShareTechnicalDetails = !navigator.userAgent.includes("Firefox/");
	if (!mayShareTechnicalDetails) {
		try {
			const permissionApi =
				browser.permissions as typeof browser.permissions & {
					request(details: { data_collection: string[] }): Promise<boolean>;
				};
			mayShareTechnicalDetails = await permissionApi.request({
				data_collection: ["technicalAndInteraction"],
			});
		} catch {
			mayShareTechnicalDetails = false;
		}
	}
	const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
	const dashboardUrl = import.meta.env.VITE_DASHBOARD_URL as string | undefined;
	if (!convexUrl || !dashboardUrl) {
		throw new Error("BrowserPop account connection is not configured.");
	}
	const redirectUri = browser.identity.getRedirectURL("browserpop");
	const state = randomSecret();
	const connectUrl = new URL("/connect-extension", dashboardUrl);
	connectUrl.searchParams.set("redirect_uri", redirectUri);
	connectUrl.searchParams.set("state", state);
	const callbackUrl = await browser.identity.launchWebAuthFlow({
		url: connectUrl.toString(),
		interactive: true,
	});
	if (!callbackUrl) throw new Error("Sign-in was cancelled.");
	const callback = new URL(callbackUrl);
	if (callback.searchParams.get("state") !== state) {
		throw new Error("The sign-in response could not be verified.");
	}
	const secret = callback.searchParams.get("code");
	if (!secret) throw new Error("The sign-in link has expired.");
	const currentInstall = await browser.storage.local.get(INSTALL_ID_KEY);
	const installId =
		(currentInstall[INSTALL_ID_KEY] as string | undefined) ??
		crypto.randomUUID();
	await browser.storage.local.set({ [INSTALL_ID_KEY]: installId });
	const platform = await browser.runtime.getPlatformInfo();
	const deviceCredential = randomSecret();
	const client = new ConvexHttpClient(convexUrl);
	const result = await client.mutation(api.pairing.exchange, {
		secret,
		deviceCredential,
		installId,
		name: mayShareTechnicalDetails
			? `${browserName()} on ${platform.os}`
			: "BrowserPop device",
		browser: mayShareTechnicalDetails ? browserName() : "Browser",
		platform: mayShareTechnicalDetails ? platform.os : "Unknown",
		deviceType: "desktop",
	});
	const account: ExtensionAccount = {
		convexUrl,
		deviceId: result.deviceId,
		deviceCredential,
		email: result.email,
		name: result.name,
	};
	await browser.storage.local.set({ [ACCOUNT_KEY]: account });
	return account;
}

export async function disconnectExtensionAccount() {
	await requireBrowserApi().storage.local.remove(ACCOUNT_KEY);
}
