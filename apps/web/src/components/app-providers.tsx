import { ClerkProvider, useAuth } from "@clerk/react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { authConfigured, clerkPublishableKey } from "@/lib/auth";

const convexUrl = import.meta.env.VITE_CONVEX_URL as string;
const convex = new ConvexReactClient(convexUrl);

export function AppProviders({ children }: { children: React.ReactNode }) {
	if (!authConfigured || !clerkPublishableKey) {
		return <ConvexProvider client={convex}>{children}</ConvexProvider>;
	}
	return (
		<ClerkProvider publishableKey={clerkPublishableKey}>
			<ConvexProviderWithClerk client={convex} useAuth={useAuth}>
				{children}
			</ConvexProviderWithClerk>
		</ClerkProvider>
	);
}
