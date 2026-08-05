export function isAllowedExtensionRedirect(
	redirectUri: string,
	configuredRedirects: string,
) {
	const allowed = new Set(
		configuredRedirects
			.split(",")
			.map((value) => value.trim())
			.filter(Boolean),
	);
	try {
		const redirect = new URL(redirectUri);
		return (
			redirect.protocol === "https:" &&
			!redirect.username &&
			!redirect.password &&
			!redirect.port &&
			!redirect.search &&
			!redirect.hash &&
			allowed.has(redirect.href)
		);
	} catch {
		return false;
	}
}
