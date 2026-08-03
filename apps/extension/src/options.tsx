import {
	CalendarClock,
	MessageSquareQuote,
	Plus,
	ShieldCheck,
	Trash2,
} from "lucide-react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
	Brand,
	ConfirmDialog,
	EmptyState,
	LoadingPanel,
	Switch,
} from "./components/ui";
import "./index.css";
import { cn } from "./lib/cn";
import { createDefaultMessages } from "./lib/defaults";
import { minutesToTime, timeToMinutes } from "./lib/schedule";
import type { BlockMessage, ExtensionState, SiteRule } from "./lib/types";
import { normalizeHostname } from "./lib/url";
import { useExtensionState } from "./lib/use-extension-state";

const WEEKDAYS = [
	{ value: 1, short: "M", label: "Monday" },
	{ value: 2, short: "T", label: "Tuesday" },
	{ value: 3, short: "W", label: "Wednesday" },
	{ value: 4, short: "T", label: "Thursday" },
	{ value: 5, short: "F", label: "Friday" },
	{ value: 6, short: "S", label: "Saturday" },
	{ value: 0, short: "S", label: "Sunday" },
];

type UpdateState = (
	updater: (current: ExtensionState) => ExtensionState,
) => Promise<void>;

function SiteRow({
	site,
	updateState,
}: {
	site: SiteRule;
	updateState: UpdateState;
}) {
	return (
		<li className="flex items-center justify-between gap-4 border-stone-200 border-b py-4 last:border-0">
			<div className="min-w-0">
				<p className="truncate font-bold">{site.hostname}</p>
			</div>
			<div className="flex shrink-0 items-center gap-4">
				<Switch
					checked={site.enabled}
					label={site.enabled ? "On" : "Off"}
					onChange={(enabled) =>
						void updateState((current) => ({
							...current,
							sites: current.sites.map((item) =>
								item.id === site.id ? { ...item, enabled } : item,
							),
						}))
					}
				/>
				<ConfirmDialog
					trigger={
						<button
							type="button"
							className="grid size-10 place-items-center rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-700 focus-visible:outline-offset-2"
							aria-label={`Remove ${site.hostname}`}
						>
							<Trash2 className="size-4" aria-hidden="true" />
						</button>
					}
					title={`Remove ${site.hostname}?`}
					description="BrowserPop will stop blocking this website. This action cannot be undone."
					onConfirm={() =>
						void updateState((current) => ({
							...current,
							sites: current.sites.filter((item) => item.id !== site.id),
						}))
					}
				/>
			</div>
		</li>
	);
}

function MessageRow({
	message,
	updateState,
}: {
	message: BlockMessage;
	updateState: UpdateState;
}) {
	const [draft, setDraft] = useState(message.text);
	const [error, setError] = useState("");

	const save = async () => {
		const text = draft.trim();
		if (!text) {
			setError("A message cannot be empty.");
			return;
		}
		if (text.length > 280) {
			setError("Keep the message to 280 characters or fewer.");
			return;
		}
		setError("");
		await updateState((current) => ({
			...current,
			messages: current.messages.map((item) =>
				item.id === message.id ? { ...item, text } : item,
			),
		}));
	};

	return (
		<li className="border-stone-200 border-b py-5 last:border-0">
			<div className="flex items-start gap-4">
				<div className="min-w-0 flex-1">
					<textarea
						className="field min-h-20 resize-y leading-6"
						maxLength={280}
						value={draft}
						onChange={(event) => setDraft(event.target.value)}
						aria-label="Block-page message"
						aria-describedby={error ? `message-error-${message.id}` : undefined}
					/>
					<div className="mt-2 flex items-center justify-between gap-3">
						<p className="text-stone-500 text-xs tabular-nums">
							{message.originallyDefault ? "Starter message" : "Custom message"}{" "}
							· {draft.length}/280
						</p>
						{draft.trim() !== message.text && (
							<button
								type="button"
								className="font-bold text-amber-700 text-sm hover:underline"
								onClick={() => void save()}
							>
								Save changes
							</button>
						)}
					</div>
					{error && (
						<p
							id={`message-error-${message.id}`}
							className="mt-2 font-semibold text-red-700 text-xs"
						>
							{error}
						</p>
					)}
				</div>
				<div className="flex shrink-0 flex-col items-end gap-3">
					<Switch
						checked={message.enabled}
						label={message.enabled ? "On" : "Off"}
						onChange={(enabled) =>
							void updateState((current) => ({
								...current,
								messages: current.messages.map((item) =>
									item.id === message.id ? { ...item, enabled } : item,
								),
							}))
						}
					/>
					<ConfirmDialog
						trigger={
							<button
								type="button"
								className="grid size-10 place-items-center rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-700 focus-visible:outline-offset-2"
								aria-label="Remove message"
							>
								<Trash2 className="size-4" aria-hidden="true" />
							</button>
						}
						title="Remove this message?"
						description="It will no longer appear when BrowserPop blocks a website."
						onConfirm={() =>
							void updateState((current) => ({
								...current,
								messages: current.messages.filter(
									(item) => item.id !== message.id,
								),
							}))
						}
					/>
				</div>
			</div>
		</li>
	);
}

function Options() {
	const { state, updateState } = useExtensionState();
	const [siteInput, setSiteInput] = useState("");
	const [siteError, setSiteError] = useState("");
	const [messageInput, setMessageInput] = useState("");
	const [messageError, setMessageError] = useState("");
	const [scheduleError, setScheduleError] = useState("");
	const [activeSection, setActiveSection] = useState<
		"sites" | "schedule" | "messages"
	>("sites");

	if (!state) return <LoadingPanel />;

	const addSite = async (event: React.FormEvent) => {
		event.preventDefault();
		try {
			const hostname = normalizeHostname(siteInput);
			if (state.sites.some((site) => site.hostname === hostname)) {
				throw new Error("That website is already in your block list.");
			}
			if (state.sites.length >= 1000)
				throw new Error("The site limit has been reached.");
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
				error instanceof Error ? error.message : "Could not add that site.",
			);
		}
	};

	const updateScheduleTime = async (
		field: "startMinutes" | "endMinutes",
		value: string,
	) => {
		const minutes = timeToMinutes(value);
		const other =
			field === "startMinutes"
				? state.schedule.endMinutes
				: state.schedule.startMinutes;
		if (minutes === other) {
			setScheduleError("Start and end times must be different.");
			return;
		}
		setScheduleError("");
		await updateState((current) => ({
			...current,
			schedule: { ...current.schedule, [field]: minutes },
		}));
	};

	const addMessage = async (event: React.FormEvent) => {
		event.preventDefault();
		const text = messageInput.trim();
		if (!text) {
			setMessageError("Write a message first.");
			return;
		}
		if (text.length > 280) {
			setMessageError("Keep the message to 280 characters or fewer.");
			return;
		}
		await updateState((current) => ({
			...current,
			messages: [
				...current.messages,
				{
					id: crypto.randomUUID(),
					text,
					enabled: true,
					originallyDefault: false,
				},
			],
		}));
		setMessageInput("");
		setMessageError("");
	};

	return (
		<main className="min-h-dvh bg-neu text-slate-800">
			<header className="px-5 pt-6 sm:px-8">
				<div className="mx-auto flex max-w-4xl items-center justify-between">
					<Brand compact />
					<Switch
						checked={state.blockerEnabled}
						label={state.blockerEnabled ? "BrowserPop on" : "BrowserPop off"}
						onChange={(blockerEnabled) =>
							void updateState((current) => ({ ...current, blockerEnabled }))
						}
					/>
				</div>
			</header>

			<div className="mx-auto max-w-4xl px-5 py-7 sm:px-8">
				<nav
					className="neu-panel grid grid-cols-3 gap-2 p-2"
					aria-label="Settings"
				>
					{(["sites", "schedule", "messages"] as const).map((section) => (
						<button
							key={section}
							type="button"
							className={
								activeSection === section ? "neu-tab-active" : "neu-tab"
							}
							onClick={() => setActiveSection(section)}
						>
							{section === "sites"
								? "Sites"
								: section === "schedule"
									? "Schedule"
									: "Messages"}
						</button>
					))}
				</nav>
				<section
					className={cn(
						"neu-panel mt-6 p-5 sm:p-7",
						activeSection !== "sites" && "hidden",
					)}
					aria-labelledby="sites-title"
				>
					<div className="flex items-start gap-4">
						<div className="hidden">
							<ShieldCheck className="size-5" aria-hidden="true" />
						</div>
						<div>
							<h1 id="sites-title" className="section-title">
								Blocked sites
							</h1>
						</div>
					</div>
					<form
						className="mt-6 flex max-w-2xl flex-col gap-3 sm:flex-row"
						onSubmit={addSite}
					>
						<div className="flex-1">
							<input
								className="field"
								value={siteInput}
								onChange={(event) => setSiteInput(event.target.value)}
								placeholder="example.com"
								aria-label="Website to block"
								aria-describedby={siteError ? "site-error" : undefined}
							/>
							{siteError && (
								<p
									id="site-error"
									className="mt-2 font-semibold text-red-700 text-xs"
								>
									{siteError}
								</p>
							)}
						</div>
						<button type="submit" className="button-primary self-start">
							<Plus className="size-4" aria-hidden="true" /> Add
						</button>
					</form>
					<div className="mt-6">
						{state.sites.length === 0 ? (
							<EmptyState>Add a site above.</EmptyState>
						) : (
							<ul>
								{state.sites.map((site) => (
									<SiteRow
										key={site.id}
										site={site}
										updateState={updateState}
									/>
								))}
							</ul>
						)}
					</div>
				</section>

				<section
					className={cn(
						"neu-panel mt-6 p-5 sm:p-7",
						activeSection !== "schedule" && "hidden",
					)}
					aria-labelledby="schedule-title"
				>
					<div className="flex items-start justify-between gap-6">
						<div className="flex items-start gap-4">
							<div className="hidden">
								<CalendarClock className="size-5" aria-hidden="true" />
							</div>
							<div>
								<h2 id="schedule-title" className="section-title">
									Schedule
								</h2>
							</div>
						</div>
						<Switch
							checked={state.schedule.enabled}
							label={state.schedule.enabled ? "On" : "Off"}
							onChange={(enabled) =>
								void updateState((current) => ({
									...current,
									schedule: { ...current.schedule, enabled },
								}))
							}
						/>
					</div>

					<div className="mt-7 grid gap-6 md:grid-cols-2">
						<div>
							<p className="mb-3 font-bold text-sm">Days</p>
							<div className="flex flex-wrap gap-2">
								{WEEKDAYS.map((day) => {
									const checked = state.schedule.weekdays.includes(day.value);
									return (
										<label
											key={day.label}
											className="relative grid size-10 place-items-center"
										>
											<input
												type="checkbox"
												className="peer sr-only"
												checked={checked}
												onChange={() =>
													void updateState((current) => ({
														...current,
														schedule: {
															...current.schedule,
															weekdays: checked
																? current.schedule.weekdays.filter(
																		(value) => value !== day.value,
																	)
																: [...current.schedule.weekdays, day.value],
														},
													}))
												}
												aria-label={day.label}
											/>
											<span className="neu-day">{day.short}</span>
										</label>
									);
								})}
							</div>
						</div>
						<div className="grid grid-cols-2 gap-4">
							<label className="font-bold text-sm">
								Start
								<input
									type="time"
									className="field mt-2 tabular-nums"
									value={minutesToTime(state.schedule.startMinutes)}
									onChange={(event) =>
										void updateScheduleTime("startMinutes", event.target.value)
									}
								/>
							</label>
							<label className="font-bold text-sm">
								End
								<input
									type="time"
									className="field mt-2 tabular-nums"
									value={minutesToTime(state.schedule.endMinutes)}
									onChange={(event) =>
										void updateScheduleTime("endMinutes", event.target.value)
									}
								/>
							</label>
						</div>
					</div>
					{scheduleError && (
						<p className="mt-4 font-semibold text-red-700 text-xs">
							{scheduleError}
						</p>
					)}
					<p className="mt-5 text-stone-500 text-xs">
						{state.schedule.timezone}
					</p>
				</section>

				<section
					className={cn(
						"neu-panel mt-6 p-5 sm:p-7",
						activeSection !== "messages" && "hidden",
					)}
					aria-labelledby="messages-title"
				>
					<div className="flex items-start justify-between gap-6">
						<div className="flex items-start gap-4">
							<div className="hidden">
								<MessageSquareQuote className="size-5" aria-hidden="true" />
							</div>
							<div>
								<h2 id="messages-title" className="section-title">
									Messages
								</h2>
							</div>
						</div>
						<ConfirmDialog
							trigger={
								<button type="button" className="button-secondary shrink-0">
									Restore defaults
								</button>
							}
							title="Restore the ten starter messages?"
							description="This replaces existing starter messages with their original text. Your custom messages will stay unchanged."
							confirmLabel="Restore"
							onConfirm={() =>
								void updateState((current) => ({
									...current,
									messages: [
										...createDefaultMessages(),
										...current.messages.filter(
											(message) => !message.originallyDefault,
										),
									],
								}))
							}
						/>
					</div>
					<form className="mt-6" onSubmit={addMessage}>
						<textarea
							className="field min-h-24 resize-y leading-6"
							maxLength={280}
							value={messageInput}
							onChange={(event) => setMessageInput(event.target.value)}
							placeholder="New message"
							aria-label="New block-page message"
							aria-describedby={messageError ? "message-error" : undefined}
						/>
						<div className="mt-3 flex items-start justify-between gap-4">
							<div>
								<p className="text-stone-500 text-xs tabular-nums">
									{messageInput.length}/280
								</p>
								{messageError && (
									<p
										id="message-error"
										className="mt-1 font-semibold text-red-700 text-xs"
									>
										{messageError}
									</p>
								)}
							</div>
							<button type="submit" className="button-primary">
								<Plus className="size-4" aria-hidden="true" /> Add
							</button>
						</div>
					</form>
					<ul className="mt-5">
						{state.messages.map((message) => (
							<MessageRow
								key={message.id}
								message={message}
								updateState={updateState}
							/>
						))}
					</ul>
					{state.messages.length === 0 && (
						<EmptyState>
							Add a message above, or restore the ten starters.
						</EmptyState>
					)}
				</section>
			</div>
		</main>
	);
}

const root = document.getElementById("root");
if (!root) throw new Error("BrowserPop root element was not found.");
createRoot(root).render(<Options />);
