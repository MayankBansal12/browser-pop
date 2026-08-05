import {
	Check,
	Clock3,
	ExternalLink,
	LogIn,
	Plus,
	Settings2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Brand, LoadingPanel, Switch } from "./components/ui";
import "./index.css";
import { connectExtensionAccount } from "./lib/account-connect";
import { browserApi } from "./lib/browser";
import { normalizeHostname } from "./lib/url";
import { useAccountSummary } from "./lib/use-account-summary";
import { useExtensionState } from "./lib/use-extension-state";

const DURATIONS = [25, 45, 60] as const;

function formatRemaining(endsAt: number, now: number) {
	const totalSeconds = Math.max(0, Math.ceil((endsAt - now) / 1000));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	return hours > 0
		? `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
		: `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function Popup() {
	const { state, updateState } = useExtensionState();
	const [now, setNow] = useState(Date.now());
	const [task, setTask] = useState("");
	const [duration, setDuration] = useState<number>(25);
	const [customMinutes, setCustomMinutes] = useState("");
	const [sessionError, setSessionError] = useState("");
	const [siteInput, setSiteInput] = useState("");
	const [siteError, setSiteError] = useState("");
	const [accountError, setAccountError] = useState("");
	const [connecting, setConnecting] = useState(false);
	const {
		account,
		summary,
		status: accountStatus,
		refresh,
	} = useAccountSummary();

	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 1000);
		return () => window.clearInterval(timer);
	}, []);

	const activeSession =
		state?.session && state.session.endsAt > now ? state.session : null;
	const progress = useMemo(() => {
		if (!activeSession?.startedAt) return 0;
		const total = activeSession.endsAt - activeSession.startedAt;
		return Math.min(
			100,
			Math.max(0, ((now - activeSession.startedAt) / total) * 100),
		);
	}, [activeSession, now]);

	if (!state) return <LoadingPanel />;

	const startSession = async (event: React.FormEvent) => {
		event.preventDefault();
		const minutes = customMinutes ? Number(customMinutes) : duration;
		if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
			setSessionError("Enter 1–1440 minutes.");
			return;
		}
		const startedAt = Date.now();
		setSessionError("");
		await updateState((current) => ({
			...current,
			blockerEnabled: true,
			session: {
				startedAt,
				endsAt: startedAt + minutes * 60_000,
				task: task.trim() || undefined,
			},
		}));
	};

	const addSite = async (event: React.FormEvent) => {
		event.preventDefault();
		try {
			const hostname = normalizeHostname(siteInput);
			if (state.sites.some((site) => site.hostname === hostname)) {
				throw new Error("Already blocked.");
			}
			if (state.sites.length >= 1000) throw new Error("Site limit reached.");
			await updateState((current) => ({
				...current,
				sites: [
					...current.sites,
					{
						id: crypto.randomUUID(),
						hostname,
						enabled: true,
						includeSubdomains: true,
						createdAt: Date.now(),
					},
				],
			}));
			setSiteInput("");
			setSiteError("");
		} catch (error) {
			setSiteError(
				error instanceof Error ? error.message : "Could not add site.",
			);
		}
	};

	const enabledCount = state.sites.filter((site) => site.enabled).length;
	const formatToday = (milliseconds: number) => {
		const minutes = Math.floor(milliseconds / 60_000);
		const hours = Math.floor(minutes / 60);
		return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
	};
	const connectAccount = async () => {
		setConnecting(true);
		setAccountError("");
		try {
			await connectExtensionAccount();
			await refresh();
		} catch (error) {
			setAccountError(
				error instanceof Error
					? error.message
					: "Could not connect your account.",
			);
		} finally {
			setConnecting(false);
		}
	};

	return (
		<main className="w-[360px] bg-neu px-4 py-4 text-slate-800">
			<header className="flex items-center justify-between">
				<Brand compact />
				<div className="flex items-center gap-2">
					<div className="[&>label>span:last-child]:sr-only">
						<Switch
							checked={state.blockerEnabled}
							label={state.blockerEnabled ? "Blocking on" : "Blocking off"}
							onChange={(blockerEnabled) =>
								void updateState((current) => ({
									...current,
									blockerEnabled,
								}))
							}
						/>
					</div>
					<button
						type="button"
						className="neu-icon-button"
						aria-label="Open settings"
						onClick={() => void browserApi?.runtime.openOptionsPage()}
					>
						<Settings2 className="size-4" aria-hidden="true" />
					</button>
				</div>
			</header>

			<section className="neu-panel mt-5 p-4" aria-label="Today's activity">
				{account ? (
					<div className="flex items-center justify-between gap-4">
						<div className="min-w-0">
							<p className="flex items-center gap-1.5 text-slate-500 text-xs">
								<Clock3 className="size-3.5" aria-hidden="true" /> Today
								{accountStatus === "offline" ? " · Offline" : ""}
							</p>
							<p className="mt-1 font-bold font-display text-2xl tabular-nums">
								{summary ? formatToday(summary.uniqueAttentionMs) : "—"}
							</p>
							<p className="mt-1 truncate text-slate-500 text-xs">
								{summary?.sites[0]?.key ?? account.email ?? "Account connected"}
							</p>
						</div>
						<button
							type="button"
							className="neu-icon-button shrink-0"
							aria-label="Open BrowserPop dashboard"
							onClick={() => {
								const dashboard = import.meta.env.VITE_DASHBOARD_URL as
									| string
									| undefined;
								if (dashboard) void browserApi?.tabs.create({ url: dashboard });
							}}
						>
							<ExternalLink className="size-4" aria-hidden="true" />
						</button>
					</div>
				) : (
					<div>
						<p className="font-bold text-sm">See your time across devices</p>
						<p className="mt-1 text-pretty text-slate-500 text-xs leading-5">
							Connect with Google or email to sync your activity.
						</p>
						<button
							type="button"
							className="neu-button mt-3 w-full"
							disabled={connecting || accountStatus === "loading"}
							onClick={() => void connectAccount()}
						>
							<LogIn className="size-4" aria-hidden="true" />
							{connecting ? "Connecting…" : "Connect account"}
						</button>
					</div>
				)}
				{accountError && (
					<p className="mt-2 text-pretty font-semibold text-red-700 text-xs">
						{accountError}
					</p>
				)}
			</section>

			{activeSession ? (
				<section className="neu-panel mt-4 p-5 text-center" aria-live="polite">
					<div className="neu-inset mx-auto grid size-36 place-items-center rounded-full">
						<div>
							<p className="font-bold font-display text-4xl tabular-nums leading-none">
								{formatRemaining(activeSession.endsAt, now)}
							</p>
							<p className="mt-2 text-slate-500 text-xs">remaining</p>
						</div>
					</div>
					<div className="mx-auto mt-5 h-1.5 max-w-56 overflow-hidden rounded-full bg-slate-300">
						<div
							className="h-full origin-left bg-slate-700"
							style={{ transform: `scaleX(${progress / 100})` }}
						/>
					</div>
					<h1 className="mt-4 line-clamp-2 text-balance font-bold text-lg">
						{activeSession.task || "Focus session"}
					</h1>
					<button
						type="button"
						className="neu-button mt-5 w-full"
						onClick={() =>
							void updateState((current) => ({ ...current, session: null }))
						}
					>
						<Check className="size-4" aria-hidden="true" /> End session
					</button>
				</section>
			) : (
				<>
					<form className="neu-panel mt-4 p-4" onSubmit={startSession}>
						<h1 className="text-balance font-bold font-display text-xl">
							Focus
						</h1>
						<label className="sr-only" htmlFor="focus-task">
							Task
						</label>
						<input
							id="focus-task"
							className="neu-field mt-4"
							value={task}
							maxLength={120}
							onChange={(event) => setTask(event.target.value)}
							placeholder="Task (optional)"
						/>

						<fieldset className="mt-3">
							<legend className="sr-only">Duration</legend>
							<div className="grid grid-cols-4 gap-2">
								{DURATIONS.map((minutes) => (
									<button
										key={minutes}
										type="button"
										className={
											duration === minutes && !customMinutes
												? "neu-choice-active"
												: "neu-choice"
										}
										onClick={() => {
											setDuration(minutes);
											setCustomMinutes("");
										}}
									>
										{minutes}m
									</button>
								))}
								<input
									type="number"
									min="1"
									max="1440"
									className="neu-choice-input"
									value={customMinutes}
									onChange={(event) => setCustomMinutes(event.target.value)}
									placeholder="Other"
									aria-label="Custom duration in minutes"
								/>
							</div>
						</fieldset>
						{sessionError && (
							<p className="mt-2 font-semibold text-red-700 text-xs">
								{sessionError}
							</p>
						)}
						<button type="submit" className="neu-primary mt-4 w-full">
							Start
						</button>
					</form>

					<section className="mt-5" aria-labelledby="sites-title">
						<div className="flex items-center justify-between px-1">
							<h2 id="sites-title" className="font-bold text-sm">
								Blocked sites
							</h2>
							<button
								type="button"
								className="text-slate-500 text-xs hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-slate-700"
								onClick={() => void browserApi?.runtime.openOptionsPage()}
							>
								{enabledCount} · Manage
							</button>
						</div>
						<form className="mt-2 flex gap-2" onSubmit={addSite}>
							<input
								className="neu-field"
								value={siteInput}
								onChange={(event) => setSiteInput(event.target.value)}
								placeholder="Add a site"
								aria-label="Website to block"
							/>
							<button
								type="submit"
								className="neu-icon-button shrink-0"
								aria-label="Add website"
							>
								<Plus className="size-4" aria-hidden="true" />
							</button>
						</form>
						{siteError && (
							<p className="mt-2 font-semibold text-red-700 text-xs">
								{siteError}
							</p>
						)}
					</section>
				</>
			)}
		</main>
	);
}

const root = document.getElementById("root");
if (!root) throw new Error("BrowserPop root element was not found.");
createRoot(root).render(<Popup />);
