import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const requiredCommonFiles = [
	"popup.html",
	"options.html",
	"blocked.html",
	"background.js",
	"content.js",
	"icons/icon-16.png",
	"icons/icon-32.png",
	"icons/icon-48.png",
	"icons/icon-128.png",
];

async function validate(target) {
	const root = resolve(`dist/${target}`);
	const manifest = JSON.parse(
		await readFile(resolve(root, "manifest.json"), "utf8"),
	);

	if (manifest.manifest_version !== 3)
		throw new Error(`${target}: expected Manifest V3`);
	if (!manifest.host_permissions?.includes("<all_urls>")) {
		throw new Error(
			`${target}: missing host access required for site blocking`,
		);
	}
	if (!manifest.permissions?.includes("declarativeNetRequest")) {
		throw new Error(`${target}: missing declarativeNetRequest permission`);
	}
	if (!manifest.permissions?.includes("scripting")) {
		throw new Error(
			`${target}: missing scripting permission for the focus dock`,
		);
	}
	if (!manifest.permissions?.includes("idle")) {
		throw new Error(
			`${target}: missing idle permission for attention tracking`,
		);
	}
	if (!manifest.permissions?.includes("identity")) {
		throw new Error(
			`${target}: missing identity permission for account pairing`,
		);
	}
	if (
		!manifest.content_scripts?.some(
			(entry) => entry.js?.includes("content.js") && entry.all_frames === true,
		)
	) {
		throw new Error(`${target}: focus dock content script is not configured`);
	}

	if (target === "chromium") {
		if (manifest.background?.service_worker !== "background.js") {
			throw new Error("chromium: background service worker is not configured");
		}
		if (manifest.background?.scripts) {
			throw new Error(
				"chromium: Firefox background scripts leaked into manifest",
			);
		}
	} else {
		if (!manifest.background?.scripts?.includes("background.js")) {
			throw new Error("firefox: background script is not configured");
		}
		if (manifest.background?.service_worker) {
			throw new Error("firefox: Chromium service worker leaked into manifest");
		}
		if (!manifest.browser_specific_settings?.gecko?.id) {
			throw new Error("firefox: missing Gecko extension ID");
		}
		const data =
			manifest.browser_specific_settings?.gecko?.data_collection_permissions;
		if (
			!data?.required?.includes("browsingActivity") ||
			!data.required.includes("personallyIdentifyingInfo")
		) {
			throw new Error(
				"firefox: browsing and account data disclosures are incomplete",
			);
		}
	}

	for (const file of requiredCommonFiles) await access(resolve(root, file));
	console.log(`✓ ${target} manifest and build files are valid`);
}

await validate("chromium");
await validate("firefox");
