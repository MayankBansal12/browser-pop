import type { AuthConfig } from "convex/server";

export default {
	providers: [
		{
			// The invalid fallback keeps local code generation deterministic. Auth stays
			// closed until the real issuer is configured in the Convex deployment.
			domain:
				process.env.CLERK_JWT_ISSUER_DOMAIN ?? "https://browser-pop.invalid",
			applicationID: "convex",
		},
	],
} satisfies AuthConfig;
