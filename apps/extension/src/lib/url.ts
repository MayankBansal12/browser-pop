export function normalizeHostname(input: string): string {
	const trimmed = input.trim();
	if (!trimmed) {
		throw new Error("Enter a website to block.");
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
	} catch {
		throw new Error("Enter a valid website, such as youtube.com.");
	}

	if (!["http:", "https:"].includes(parsed.protocol)) {
		throw new Error("Only regular http and https websites can be blocked.");
	}

	const hostname = parsed.hostname
		.toLowerCase()
		.replace(/^www\./, "")
		.replace(/\.$/, "");

	if (!hostname || hostname.includes(" ") || !hostname.includes(".")) {
		throw new Error("Enter a complete domain, such as youtube.com.");
	}

	return hostname;
}
