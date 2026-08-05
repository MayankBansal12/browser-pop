import { api } from "@browser-pop/backend/convex/_generated/api";
import { SignInButton, useAuth } from "@clerk/react";
import { useMutation } from "convex/react";
import { ArrowRight, Clock3, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Dashboard } from "@/components/dashboard";
import { authConfigured } from "@/lib/auth";

export function meta() {
	return [
		{ title: "BrowserPop — Your attention, clearly" },
		{
			name: "description",
			content: "Private, cross-device browser attention tracking.",
		},
	];
}

function SignedInShell() {
	const initialize = useMutation(api.accounts.initialize);
	const [ready, setReady] = useState(false);
	useEffect(() => {
		void initialize({}).then(() => setReady(true));
	}, [initialize]);
	if (!ready) {
		return (
			<main className="grid min-h-dvh place-items-center bg-[#f4f1ea]">
				<p className="text-sm text-stone-500">Preparing your dashboard…</p>
			</main>
		);
	}
	return <Dashboard />;
}

function AccountEntry() {
	const { isLoaded, isSignedIn } = useAuth();
	if (!isLoaded)
		return <div className="h-12" role="status" aria-label="Loading account" />;
	if (isSignedIn) return <SignedInShell />;
	return (
		<SignInButton mode="modal">
			<button
				type="button"
				className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-stone-900 px-5 font-semibold text-white shadow-sm transition-transform duration-150 active:scale-[.97]"
			>
				Continue with Google or email
				<ArrowRight className="size-4" aria-hidden="true" />
			</button>
		</SignInButton>
	);
}

export default function Home() {
	if (authConfigured) return <AccountEntry />;
	return (
		<main className="min-h-dvh bg-[#f4f1ea] px-6 py-16 text-stone-900">
			<div className="mx-auto max-w-5xl">
				<div className="max-w-3xl">
					<p className="font-semibold text-amber-700 text-sm">BrowserPop</p>
					<h1 className="mt-5 text-balance font-semibold text-5xl leading-[1.04] sm:text-7xl">
						See where your attention actually goes.
					</h1>
					<p className="mt-6 max-w-2xl text-pretty text-lg text-stone-600 leading-8">
						Foreground browser time, deduplicated across every device, with
						focus and blocking built in.
					</p>
				</div>

				<div className="mt-10 max-w-md">
					<p className="text-pretty rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 text-sm">
						Add the Clerk publishable key to enable Google and email sign-in.
					</p>
				</div>

				<div className="mt-24 grid gap-4 sm:grid-cols-2">
					{[
						[
							Clock3,
							"Foreground only",
							"Background tabs and private windows never inflate your time.",
						],
						[
							ShieldCheck,
							"Private by design",
							"BrowserPop stores hostnames—not page titles, paths, or queries.",
						],
					].map(([Icon, title, copy]) => (
						<section
							key={String(title)}
							className="rounded-2xl border border-stone-200 bg-white p-6"
						>
							<Icon className="size-5 text-amber-700" aria-hidden="true" />
							<h2 className="mt-5 font-semibold text-lg">{String(title)}</h2>
							<p className="mt-2 text-pretty text-stone-600 leading-7">
								{String(copy)}
							</p>
						</section>
					))}
				</div>
			</div>
		</main>
	);
}
