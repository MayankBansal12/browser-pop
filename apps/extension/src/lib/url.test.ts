import { describe, expect, it } from "vitest";
import { normalizeHostname } from "./url";

describe("normalizeHostname", () => {
	it("normalizes full URLs and removes www", () => {
		expect(normalizeHostname("https://www.YouTube.com/watch?v=123")).toBe(
			"youtube.com",
		);
	});

	it("accepts a plain hostname", () => {
		expect(normalizeHostname("instagram.com")).toBe("instagram.com");
	});

	it("rejects browser-internal and incomplete addresses", () => {
		expect(() => normalizeHostname("chrome://extensions")).toThrow();
		expect(() => normalizeHostname("localhost")).toThrow();
	});
});
