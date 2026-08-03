import { ArrowLeft, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Brand, LoadingPanel } from "./components/ui";
import "./index.css";
import { browserApi } from "./lib/browser";
import { getBlockingReason } from "./lib/schedule";
import { useExtensionState } from "./lib/use-extension-state";

const FALLBACK_MESSAGE = "Return to what matters.";

function formatRemaining(endsAt: number, now: number) {
	const seconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function Blocked() {
	const { state } = useExtensionState();
	const [message, setMessage] = useState(FALLBACK_MESSAGE);
	const [now, setNow] = useState(Date.now());
	const hasChosenMessage = useRef(false);

	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 1000);
		return () => window.clearInterval(timer);
	}, []);

	useEffect(() => {
		if (!state || hasChosenMessage.current) return;
		hasChosenMessage.current = true;
		const enabled = state.messages.filter(
			(item) => item.enabled && item.text.trim(),
		);
		const selected = enabled[Math.floor(Math.random() * enabled.length)];
		setMessage(selected?.text || FALLBACK_MESSAGE);
	}, [state]);

	if (!state) return <LoadingPanel />;

	const reason = getBlockingReason(state, new Date(now));
	const activeSession =
		reason === "session" && state.session ? state.session : null;
	const leave = () => {
		if (window.history.length > 1) window.history.back();
		else void browserApi?.runtime.sendMessage({ type: "CLOSE_BLOCKED_TAB" });
	};

	return (
		<main className="flex min-h-dvh bg-neu p-5 text-slate-800 sm:p-8">
			<div className="mx-auto flex w-full max-w-4xl flex-col">
				<header className="flex items-center justify-between">
					<Brand compact />
					<button
						type="button"
						className="neu-icon-button"
						aria-label="Close tab"
						onClick={() =>
							void browserApi?.runtime.sendMessage({
								type: "CLOSE_BLOCKED_TAB",
							})
						}
					>
						<X className="size-4" aria-hidden="true" />
					</button>
				</header>

				<section className="flex flex-1 items-center justify-center py-12">
					<div className="neu-panel w-full max-w-xl p-7 text-center sm:p-10">
						{activeSession ? (
							<>
								<p className="text-slate-500 text-sm">Focus session</p>
								<p className="mt-4 font-bold font-display text-6xl tabular-nums leading-none sm:text-7xl">
									{formatRemaining(activeSession.endsAt, now)}
								</p>
								<h1 className="mx-auto mt-6 max-w-md text-balance font-bold text-2xl leading-8">
									{activeSession.task || "Stay focused"}
								</h1>
							</>
						) : (
							<>
								<p className="text-slate-500 text-sm">Site blocked</p>
								<h1 className="mx-auto mt-5 max-w-md text-balance font-bold font-display text-4xl leading-tight sm:text-5xl">
									{message}
								</h1>
							</>
						)}

						<button
							type="button"
							className="neu-primary mt-8 px-7"
							onClick={leave}
						>
							<ArrowLeft className="size-4" aria-hidden="true" /> Go back
						</button>
					</div>
				</section>
			</div>
		</main>
	);
}

const root = document.getElementById("root");
if (!root) throw new Error("BrowserPop root element was not found.");
createRoot(root).render(<Blocked />);
