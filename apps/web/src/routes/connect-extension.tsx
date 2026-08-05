import { api } from "@browser-pop/backend/convex/_generated/api";
import { SignInButton, useAuth } from "@clerk/react";
import { useMutation } from "convex/react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { authConfigured } from "@/lib/auth";

const extensionRedirects = new Set(
	((import.meta.env.VITE_EXTENSION_REDIRECT_URLS as string | undefined) ?? "")
		.split(",")
		.map((value) => value.trim())
		.filter(Boolean),
);

function validExtensionRedirect(value: string) {
	try {
		const url = new URL(value);
		return (
			url.protocol === "https:" &&
			!url.username &&
			!url.password &&
			!url.port &&
			!url.search &&
			!url.hash &&
			extensionRedirects.has(url.href)
		);
	} catch {
		return false;
	}
}

function createSecret() {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return btoa(String.fromCharCode(...bytes))
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replaceAll("=", "");
}

function PairExtension() {
	const [params] = useSearchParams();
	const createPairing = useMutation(api.pairing.create);
	const started = useRef(false);
	const [error, setError] = useState("");
	useEffect(() => {
		if (started.current) return;
		started.current = true;
		const redirectUri = params.get("redirect_uri") ?? "";
		const state = params.get("state") ?? "";
		if (!validExtensionRedirect(redirectUri) || state.length < 16) {
			setError("This extension connection request is invalid.");
			return;
		}
		const secret = createSecret();
		void createPairing({ secret, redirectUri })
			.then(() => {
				const callback = new URL(redirectUri);
				callback.searchParams.set("code", secret);
				callback.searchParams.set("state", state);
				window.location.assign(callback.toString());
			})
			.catch(() => setError("Could not connect BrowserPop. Please try again."));
	}, [createPairing, params]);
	return error ? (
		<p className="text-pretty text-red-700">{error}</p>
	) : (
		<div className="flex items-center gap-3 text-stone-600">
			<Loader2 className="size-5 animate-spin" aria-hidden="true" />
			Finishing the secure connection…
		</div>
	);
}

function ConnectionEntry() {
	const { isLoaded, isSignedIn } = useAuth();
	if (!isLoaded)
		return <div className="h-12" role="status" aria-label="Loading account" />;
	if (isSignedIn) return <PairExtension />;
	return (
		<SignInButton mode="modal">
			<button
				type="button"
				className="min-h-12 w-full rounded-xl bg-stone-900 px-5 font-semibold text-white transition-transform duration-150 active:scale-[.97]"
			>
				Continue with Google or email
			</button>
		</SignInButton>
	);
}

export default function ConnectExtension() {
	return (
		<main className="grid min-h-dvh place-items-center bg-[#f4f1ea] p-6 text-stone-900">
			<section className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
				<CheckCircle2 className="size-7 text-amber-700" aria-hidden="true" />
				<h1 className="mt-6 text-balance font-semibold text-3xl">
					Connect BrowserPop
				</h1>
				<p className="mt-3 text-pretty text-stone-600 leading-7">
					Sign in once to securely link this browser with your dashboard.
				</p>
				<div className="mt-8">
					{authConfigured ? (
						<ConnectionEntry />
					) : (
						<p className="text-pretty text-amber-800 text-sm">
							Authentication has not been configured for this deployment.
						</p>
					)}
				</div>
			</section>
		</main>
	);
}
