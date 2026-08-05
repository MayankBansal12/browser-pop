import { ArrowLeft, EyeOff, ShieldCheck } from "lucide-react";
import { Link } from "react-router";

export function meta() {
	return [
		{ title: "Privacy — BrowserPop" },
		{
			name: "description",
			content: "How BrowserPop handles browser attention data.",
		},
	];
}

export default function Privacy() {
	return (
		<main className="min-h-dvh bg-[#f4f1ea] px-5 py-10 text-stone-900 sm:px-8 sm:py-16">
			<article className="mx-auto max-w-3xl">
				<Link
					to="/"
					className="inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm text-stone-600 hover:bg-white"
				>
					<ArrowLeft className="size-4" /> Back to BrowserPop
				</Link>
				<div className="mt-10 flex items-center gap-3">
					<div className="grid size-11 place-items-center rounded-2xl bg-stone-900 text-white">
						<ShieldCheck className="size-5" />
					</div>
					<div>
						<p className="font-medium text-[#b65134] text-sm">Privacy</p>
						<h1 className="text-balance font-semibold text-4xl">
							Attention without page content.
						</h1>
					</div>
				</div>
				<p className="mt-8 text-pretty text-lg text-stone-600 leading-8">
					BrowserPop records the exact hostname in the foreground, timestamps,
					duration, and whether media was playing. It does not collect full
					URLs, paths, query parameters, page titles, search terms, page text,
					form input, or private-window activity.
				</p>
				<div className="mt-10 grid gap-4 sm:grid-cols-2">
					<section className="rounded-2xl border border-stone-200 bg-white p-6">
						<EyeOff className="size-5 text-[#c85f3d]" />
						<h2 className="mt-5 font-semibold text-lg">Always excluded</h2>
						<p className="mt-2 text-pretty text-stone-600 leading-7">
							Private browsing, background tabs, browser-owned pages, and exact
							hostnames you exclude.
						</p>
					</section>
					<section className="rounded-2xl border border-stone-200 bg-white p-6">
						<ShieldCheck className="size-5 text-[#c85f3d]" />
						<h2 className="mt-5 font-semibold text-lg">Your controls</h2>
						<p className="mt-2 text-pretty text-stone-600 leading-7">
							Export, retention limits, device revocation, exclusions, and
							permanent account deletion live in Settings.
						</p>
					</section>
				</div>
				<section className="mt-10 space-y-7 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8">
					<div>
						<h2 className="font-semibold text-xl">Why data is processed</h2>
						<p className="mt-2 text-pretty text-stone-600 leading-7">
							Only to provide personal reports, cross-device synchronization,
							focus sessions, and website blocking. BrowserPop does not sell
							activity data or use it for advertising.
						</p>
					</div>
					<div>
						<h2 className="font-semibold text-xl">Service providers</h2>
						<p className="mt-2 text-pretty text-stone-600 leading-7">
							The configured Convex deployment stores product data. Clerk
							handles Google and email authentication. Firefox users can decline
							sharing browser and operating-system details used for the default
							device name.
						</p>
					</div>
					<div>
						<h2 className="font-semibold text-xl">Local resilience</h2>
						<p className="mt-2 text-pretty text-stone-600 leading-7">
							The extension keeps a local cache and offline queue so tracking
							and blocking continue without a network connection. Synced data
							can be deleted from the dashboard.
						</p>
					</div>
				</section>
			</article>
		</main>
	);
}
