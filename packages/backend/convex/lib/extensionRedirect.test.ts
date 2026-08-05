import { describe, expect, it } from "vitest";
import { isAllowedExtensionRedirect } from "./extensionRedirect";

const chromium = "https://browserpop-id.chromiumapp.org/browserpop";
const firefox = "https://browserpop-id.extensions.allizom.org/browserpop";
const configured = `${chromium},${firefox}`;

describe("isAllowedExtensionRedirect", () => {
	it("allows only exact configured callbacks", () => {
		expect(isAllowedExtensionRedirect(chromium, configured)).toBe(true);
		expect(isAllowedExtensionRedirect(firefox, configured)).toBe(true);
	});

	it("rejects other extension IDs and callback variations", () => {
		expect(
			isAllowedExtensionRedirect(
				"https://malicious.chromiumapp.org/browserpop",
				configured,
			),
		).toBe(false);
		expect(isAllowedExtensionRedirect(`${chromium}/extra`, configured)).toBe(
			false,
		);
		expect(
			isAllowedExtensionRedirect(`${chromium}?next=evil`, configured),
		).toBe(false);
	});
});
