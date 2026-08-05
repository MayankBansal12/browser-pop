import { api } from "@browser-pop/backend/convex/_generated/api";
import type { Id } from "@browser-pop/backend/convex/_generated/dataModel";
import { UserButton, useClerk } from "@clerk/react";
import { useConvex, useMutation, useQuery } from "convex/react";
import {
	AlertCircle,
	Clock3,
	Download,
	EyeOff,
	Film,
	Globe2,
	Laptop2,
	MonitorSmartphone,
	Plus,
	Settings2,
	ShieldCheck,
	Trash2,
	X,
} from "lucide-react";
import { AlertDialog } from "radix-ui";
import { useEffect, useMemo, useState } from "react";

type Section = "overview" | "sites" | "devices" | "settings";
type Range = "today" | "7d" | "30d";
type Device = {
	_id: Id<"devices">;
	name: string;
	browser: string;
	platform: string;
	lastSeenAt: number;
};
type TimelineItem = {
	deviceId: string;
	hostname?: string;
	kind: "active" | "media" | "idle";
	startedAt: number;
	endedAt: number;
};
type DurationGroup = { key: string; durationMs: number };
type Summary = {
	uniqueAttentionMs: number;
	activeMs: number;
	mediaMs: number;
	idleMs: number;
	sites: DurationGroup[];
	devices: DurationGroup[];
	timeline: TimelineItem[];
};

function formatDuration(milliseconds: number, compact = false) {
	const totalMinutes = Math.floor(milliseconds / 60_000);
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	if (compact) return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
	return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

function rangeStart(range: Range, end: number) {
	const now = new Date(end);
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	if (range === "7d") today.setDate(today.getDate() - 6);
	if (range === "30d") today.setDate(today.getDate() - 29);
	return today.getTime();
}

function Metric({
	label,
	value,
	detail,
	icon: Icon,
}: {
	label: string;
	value: string;
	detail: string;
	icon: typeof Clock3;
}) {
	return (
		<section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-[0_1px_2px_rgba(41,37,36,.04)]">
			<div className="flex items-center justify-between">
				<p className="font-medium text-sm text-stone-500">{label}</p>
				<Icon className="size-4 text-[#c85f3d]" aria-hidden="true" />
			</div>
			<p className="mt-4 font-semibold text-3xl text-stone-950 tabular-nums">
				{value}
			</p>
			<p className="mt-2 text-pretty text-stone-500 text-xs">{detail}</p>
		</section>
	);
}

function ActivityTimeline({
	summary,
	devices,
	start,
	end,
}: {
	summary: Summary;
	devices: Device[];
	start: number;
	end: number;
}) {
	const colors = ["#c85f3d", "#3f7665", "#65759b", "#9a7541"];
	const lanes = devices.map((device, index) => ({
		...device,
		color: colors[index % colors.length],
		intervals: summary.timeline.filter(
			(item) => item.deviceId === device._id && item.kind !== "idle",
		),
	}));
	return (
		<section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
			<div className="flex items-end justify-between gap-4">
				<div>
					<h2 className="text-balance font-semibold text-lg">
						Attention timeline
					</h2>
					<p className="mt-1 text-pretty text-sm text-stone-500">
						Overlaps stay visible; the headline total counts them once.
					</p>
				</div>
				<div className="hidden text-right sm:block">
					<p className="font-semibold tabular-nums">
						{formatDuration(summary.uniqueAttentionMs, true)}
					</p>
					<p className="text-stone-400 text-xs">unique time</p>
				</div>
			</div>
			<div className="mt-7 space-y-5">
				{lanes.length ? (
					lanes.map((lane) => (
						<div
							key={lane._id}
							className="grid grid-cols-[7rem_1fr] items-center gap-4"
						>
							<div className="min-w-0">
								<p className="truncate font-medium text-sm">{lane.name}</p>
								<p className="text-stone-400 text-xs">
									{formatDuration(
										summary.devices.find((item) => item.key === lane._id)
											?.durationMs ?? 0,
										true,
									)}
								</p>
							</div>
							<div className="relative h-8 overflow-hidden rounded-lg bg-stone-100">
								{lane.intervals.map((item) => {
									const left = ((item.startedAt - start) / (end - start)) * 100;
									const width = Math.max(
										0.25,
										((item.endedAt - item.startedAt) / (end - start)) * 100,
									);
									return (
										<span
											key={`${item.deviceId}-${item.startedAt}-${item.endedAt}-${item.hostname ?? "idle"}-${item.kind}`}
											className="absolute inset-y-1 rounded-sm"
											title={`${item.hostname} · ${formatDuration(item.endedAt - item.startedAt, true)}`}
											style={{
												left: `${left}%`,
												width: `${width}%`,
												backgroundColor: lane.color,
											}}
										/>
									);
								})}
							</div>
						</div>
					))
				) : (
					<p className="rounded-xl bg-stone-50 p-6 text-center text-sm text-stone-500">
						Connect the extension to see device activity here.
					</p>
				)}
			</div>
		</section>
	);
}

function SiteList({
	sites,
	expanded = false,
}: {
	sites: DurationGroup[];
	expanded?: boolean;
}) {
	const shown = expanded ? sites : sites.slice(0, 6);
	const maximum = shown[0]?.durationMs || 1;
	return (
		<section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
			<h2 className="text-balance font-semibold text-lg">
				{expanded ? "All sites" : "Top sites"}
			</h2>
			<p className="mt-1 text-pretty text-sm text-stone-500">
				Subdomains are reported as separate products.
			</p>
			<div className="mt-6 space-y-5">
				{shown.length ? (
					shown.map((site, index) => (
						<div key={site.key}>
							<div className="flex items-center justify-between gap-4 text-sm">
								<p className="min-w-0 truncate font-medium">
									<span className="mr-3 inline-block w-4 text-right text-stone-400 tabular-nums">
										{index + 1}
									</span>
									{site.key}
								</p>
								<p className="shrink-0 font-medium text-stone-600 tabular-nums">
									{formatDuration(site.durationMs, true)}
								</p>
							</div>
							<div className="mt-2 ml-7 h-1.5 overflow-hidden rounded-full bg-stone-100">
								<div
									className="h-full origin-left rounded-full bg-[#c85f3d]"
									style={{ transform: `scaleX(${site.durationMs / maximum})` }}
								/>
							</div>
						</div>
					))
				) : (
					<p className="rounded-xl bg-stone-50 p-6 text-center text-sm text-stone-500">
						Your first tracked site will appear here.
					</p>
				)}
			</div>
		</section>
	);
}

function SettingsPanel({ devices }: { devices: Device[] }) {
	const preferences = useQuery(api.preferences.get);
	const updatePreferences = useMutation(api.preferences.update);
	const renameDevice = useMutation(api.devices.rename);
	const revokeDevice = useMutation(api.devices.revoke);
	const removeAccount = useMutation(api.accounts.remove);
	const convex = useConvex();
	const { signOut } = useClerk();
	const [exclusion, setExclusion] = useState("");
	const [saving, setSaving] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [exportProgress, setExportProgress] = useState("");
	const [error, setError] = useState("");
	if (!preferences)
		return (
			<div className="h-40 animate-pulse rounded-2xl bg-stone-200 motion-reduce:animate-none" />
		);
	const save = async (patch: Partial<typeof preferences>) => {
		setSaving(true);
		setError("");
		try {
			const next = { ...preferences, ...patch };
			await updatePreferences({
				idleThresholdSeconds: next.idleThresholdSeconds,
				focusIslandHidden: next.focusIslandHidden,
				dataRetentionDays: next.dataRetentionDays,
				exclusions: next.exclusions,
			});
		} catch (caught) {
			setError(
				caught instanceof Error ? caught.message : "Could not save settings.",
			);
		} finally {
			setSaving(false);
		}
	};
	const exportData = async () => {
		setExporting(true);
		setError("");
		try {
			const profile = await convex.query(api.accounts.exportData, {});
			const collections = [
				"devices",
				"intervals",
				"focusSessions",
				"blockRules",
				"exclusions",
			] as const;
			const rows: Record<(typeof collections)[number], unknown[]> = {
				devices: [],
				intervals: [],
				focusSessions: [],
				blockRules: [],
				exclusions: [],
			};
			for (const collection of collections) {
				setExportProgress(`Exporting ${collection}…`);
				let cursor: string | null = null;
				let complete = false;
				while (!complete) {
					const result: {
						page: unknown[];
						continueCursor: string;
						isDone: boolean;
					} = await convex.query(api.accounts.exportPage, {
						collection,
						cutoff: profile.exportedAt,
						paginationOpts: {
							cursor,
							numItems: 500,
							maximumRowsRead: 1_000,
							maximumBytesRead: 4 * 1024 * 1024,
						},
					});
					rows[collection].push(...result.page);
					cursor = result.continueCursor;
					complete = result.isDone;
				}
			}
			const data = {
				...profile,
				...rows,
				counts: Object.fromEntries(
					collections.map((collection) => [
						collection,
						rows[collection].length,
					]),
				),
			};
			const blob = new Blob([JSON.stringify(data, null, 2)], {
				type: "application/json",
			});
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = `browserpop-export-${new Date().toISOString().slice(0, 10)}.json`;
			link.click();
			URL.revokeObjectURL(link.href);
		} catch (caught) {
			setError(
				caught instanceof Error
					? caught.message
					: "Could not export your data.",
			);
		} finally {
			setExporting(false);
			setExportProgress("");
		}
	};
	return (
		<div className="grid gap-6 lg:grid-cols-2">
			<section className="rounded-2xl border border-stone-200 bg-white p-6">
				<div className="flex items-center gap-3">
					<Clock3 className="size-5 text-[#c85f3d]" />
					<div>
						<h2 className="font-semibold">Attention rules</h2>
						<p className="text-sm text-stone-500">
							How BrowserPop decides what counts.
						</p>
					</div>
				</div>
				<label
					className="mt-6 block font-medium text-sm"
					htmlFor="idle-threshold"
				>
					Idle after
				</label>
				<label className="mt-5 block font-medium text-sm" htmlFor="retention">
					Activity retention
				</label>
				<select
					id="retention"
					className="mt-2 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
					value={preferences.dataRetentionDays ?? ""}
					disabled={saving}
					onChange={(event) =>
						void save({
							dataRetentionDays: event.target.value
								? Number(event.target.value)
								: undefined,
						})
					}
				>
					<option value="">Keep until I delete it</option>
					<option value={365}>1 year</option>
					<option value={90}>90 days</option>
				</select>
				<select
					id="idle-threshold"
					className="mt-2 min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
					value={preferences.idleThresholdSeconds}
					disabled={saving}
					onChange={(event) =>
						void save({ idleThresholdSeconds: Number(event.target.value) })
					}
				>
					<option value={60}>1 minute</option>
					<option value={300}>5 minutes</option>
					<option value={600}>10 minutes</option>
					<option value={900}>15 minutes</option>
				</select>
				<label className="mt-5 flex min-h-11 items-center justify-between gap-4">
					<span>
						<span className="block font-medium text-sm">Hide focus island</span>
						<span className="text-stone-500 text-xs">
							The extension popup still shows active sessions.
						</span>
					</span>
					<input
						type="checkbox"
						className="size-5 accent-[#c85f3d]"
						checked={preferences.focusIslandHidden}
						onChange={(event) =>
							void save({ focusIslandHidden: event.target.checked })
						}
					/>
				</label>
			</section>

			<section className="rounded-2xl border border-stone-200 bg-white p-6">
				<div className="flex items-center gap-3">
					<EyeOff className="size-5 text-[#c85f3d]" />
					<div>
						<h2 className="font-semibold">Never track</h2>
						<p className="text-sm text-stone-500">
							Exact hostnames excluded on every device.
						</p>
					</div>
				</div>
				<form
					className="mt-6 flex gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						const value = exclusion.toLowerCase().trim();
						if (value)
							void save({
								exclusions: [...preferences.exclusions, value],
							}).then(() => setExclusion(""));
					}}
				>
					<input
						className="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 px-3 text-sm"
						value={exclusion}
						onChange={(event) => setExclusion(event.target.value)}
						placeholder="example.com"
						aria-label="Hostname to exclude"
					/>
					<button
						type="submit"
						className="grid size-11 place-items-center rounded-xl bg-stone-900 text-white active:scale-[.97]"
						aria-label="Add exclusion"
					>
						<Plus className="size-4" />
					</button>
				</form>
				<ul className="mt-4 space-y-2">
					{preferences.exclusions.map((hostname) => (
						<li
							key={hostname}
							className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-sm"
						>
							<span className="truncate">{hostname}</span>
							<button
								type="button"
								className="grid size-8 place-items-center rounded-lg text-stone-500 hover:bg-stone-200"
								aria-label={`Remove ${hostname}`}
								onClick={() =>
									void save({
										exclusions: preferences.exclusions.filter(
											(item) => item !== hostname,
										),
									})
								}
							>
								<X className="size-4" />
							</button>
						</li>
					))}
				</ul>
			</section>

			<section className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-2">
				<div className="flex items-center gap-3">
					<MonitorSmartphone className="size-5 text-[#c85f3d]" />
					<div>
						<h2 className="font-semibold">Connected devices</h2>
						<p className="text-sm text-stone-500">
							Rename or revoke a browser installation.
						</p>
					</div>
				</div>
				<div className="mt-5 divide-y divide-stone-200">
					{devices.map((device) => (
						<div key={device._id} className="flex items-center gap-4 py-4">
							<div className="grid size-10 place-items-center rounded-xl bg-stone-100">
								<Laptop2 className="size-4" />
							</div>
							<div className="min-w-0 flex-1">
								<input
									className="w-full truncate bg-transparent font-medium outline-none focus:underline"
									defaultValue={device.name}
									aria-label="Device name"
									onBlur={(event) => {
										const name = event.target.value.trim();
										if (name && name !== device.name)
											void renameDevice({ deviceId: device._id, name });
									}}
								/>
								<p className="text-stone-500 text-xs">
									{device.browser} · last seen{" "}
									{new Date(device.lastSeenAt).toLocaleDateString()}
								</p>
							</div>
							<button
								type="button"
								className="grid size-10 place-items-center rounded-xl text-stone-500 hover:bg-red-50 hover:text-red-700"
								aria-label={`Revoke ${device.name}`}
								onClick={() => void revokeDevice({ deviceId: device._id })}
							>
								<Trash2 className="size-4" />
							</button>
						</div>
					))}
				</div>
			</section>

			<section className="rounded-2xl border border-stone-200 bg-white p-6 lg:col-span-2">
				<div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
					<div>
						<h2 className="font-semibold">Your data</h2>
						<p className="mt-1 text-pretty text-sm text-stone-500">
							Download a JSON copy or permanently remove your account.
						</p>
						<a
							href="/privacy"
							className="mt-2 inline-block font-medium text-[#a74a31] text-xs hover:underline"
						>
							Read the privacy details
						</a>
					</div>
					<div className="flex gap-3">
						<button
							type="button"
							className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 px-4 font-medium text-sm active:scale-[.97] disabled:cursor-wait disabled:opacity-60"
							onClick={() => void exportData()}
							disabled={exporting}
						>
							<Download className="size-4" />
							{exporting ? exportProgress || "Preparing…" : "Export"}
						</button>
						<AlertDialog.Root>
							<AlertDialog.Trigger asChild>
								<button
									type="button"
									className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-700 px-4 font-medium text-sm text-white active:scale-[.97]"
								>
									<Trash2 className="size-4" />
									Delete account
								</button>
							</AlertDialog.Trigger>
							<AlertDialog.Portal>
								<AlertDialog.Overlay className="fixed inset-0 z-40 bg-stone-950/55" />
								<AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-xl">
									<AlertDialog.Title className="text-balance font-semibold text-2xl">
										Delete BrowserPop account?
									</AlertDialog.Title>
									<AlertDialog.Description className="mt-3 text-pretty text-stone-600 leading-7">
										This permanently deletes activity, devices, focus sessions,
										and settings. Export first if you need a copy.
									</AlertDialog.Description>
									<div className="mt-6 flex justify-end gap-3">
										<AlertDialog.Cancel asChild>
											<button
												type="button"
												className="min-h-11 rounded-xl border border-stone-300 px-4 font-medium text-sm"
											>
												Cancel
											</button>
										</AlertDialog.Cancel>
										<AlertDialog.Action asChild>
											<button
												type="button"
												className="min-h-11 rounded-xl bg-red-700 px-4 font-medium text-sm text-white"
												onClick={() =>
													void removeAccount({}).then(() => signOut())
												}
											>
												Delete permanently
											</button>
										</AlertDialog.Action>
									</div>
								</AlertDialog.Content>
							</AlertDialog.Portal>
						</AlertDialog.Root>
					</div>
				</div>
			</section>
			{error && (
				<p className="flex items-center gap-2 text-red-700 text-sm lg:col-span-2">
					<AlertCircle className="size-4" />
					{error}
				</p>
			)}
		</div>
	);
}

export function Dashboard() {
	const [section, setSection] = useState<Section>("overview");
	const [range, setRange] = useState<Range>("today");
	const [end, setEnd] = useState(() => Date.now());
	useEffect(() => {
		const refresh = () => {
			if (document.visibilityState === "visible") setEnd(Date.now());
		};
		const timer = window.setInterval(refresh, 60_000);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, []);
	const start = useMemo(() => rangeStart(range, end), [range, end]);
	const summary = useQuery(api.activity.summary, { start, end });
	const devices = useQuery(api.devices.list) ?? [];
	const nav = [
		["overview", Clock3, "Overview"],
		["sites", Globe2, "Sites"],
		["devices", MonitorSmartphone, "Devices"],
		["settings", Settings2, "Settings"],
	] as const;
	return (
		<div className="min-h-dvh bg-[#f4f1ea] text-stone-900">
			<header className="border-stone-200 border-b bg-[#f4f1ea]/95 px-5 py-4 sm:px-8">
				<div className="mx-auto flex max-w-7xl items-center justify-between">
					<div className="flex items-center gap-3">
						<div className="grid size-9 place-items-center rounded-xl bg-stone-900 font-semibold text-white">
							B
						</div>
						<div>
							<p className="font-semibold leading-none">BrowserPop</p>
							<p className="mt-1 text-[11px] text-stone-500">
								Attention, clearly.
							</p>
						</div>
					</div>
					<UserButton />
				</div>
			</header>
			<div className="mx-auto grid max-w-7xl gap-7 px-5 py-7 sm:px-8 lg:grid-cols-[12rem_1fr]">
				<nav
					className="flex gap-1 overflow-x-auto lg:flex-col"
					aria-label="Dashboard sections"
				>
					{nav.map(([value, Icon, label]) => (
						<button
							key={value}
							type="button"
							className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-sm ${section === value ? "bg-stone-900 font-medium text-white" : "text-stone-600 hover:bg-white"}`}
							onClick={() => setSection(value)}
						>
							<Icon className="size-4" />
							{label}
						</button>
					))}
				</nav>
				<main className="min-w-0">
					<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
						<div>
							<p className="font-medium text-[#b65134] text-sm">
								{section === "overview"
									? "Your attention"
									: section[0].toUpperCase() + section.slice(1)}
							</p>
							<h1 className="mt-2 text-balance font-semibold text-3xl sm:text-4xl">
								{section === "overview"
									? "A clear view of your day."
									: section === "sites"
										? "Where your time went."
										: section === "devices"
											? "Every device, one timeline."
											: "Privacy and account controls."}
							</h1>
						</div>
						{section !== "settings" && (
							<div className="flex rounded-xl border border-stone-200 bg-white p-1">
								{(["today", "7d", "30d"] as Range[]).map((item) => (
									<button
										key={item}
										type="button"
										className={`min-h-9 rounded-lg px-3 text-xs ${range === item ? "bg-stone-900 font-medium text-white" : "text-stone-500"}`}
										onClick={() => {
											setRange(item);
											setEnd(Date.now());
										}}
									>
										{item === "today" ? "Today" : item}
									</button>
								))}
							</div>
						)}
					</div>
					{!summary && section !== "settings" ? (
						<div className="mt-8 grid gap-4 sm:grid-cols-3">
							<div className="h-32 animate-pulse rounded-2xl bg-stone-200 motion-reduce:animate-none sm:col-span-3" />
						</div>
					) : null}
					{summary && section === "overview" && (
						<div className="mt-8 space-y-6">
							<div className="grid gap-4 sm:grid-cols-3">
								<Metric
									label="Focused time"
									value={formatDuration(summary.uniqueAttentionMs, true)}
									detail="Deduplicated across every connected device."
									icon={Clock3}
								/>
								<Metric
									label="Media"
									value={formatDuration(summary.mediaMs, true)}
									detail="Foreground audio or video playback."
									icon={Film}
								/>
								<Metric
									label="Idle"
									value={formatDuration(summary.idleMs, true)}
									detail="Kept separate and never added to sites."
									icon={ShieldCheck}
								/>
							</div>
							<ActivityTimeline
								summary={summary}
								devices={devices}
								start={start}
								end={end}
							/>
							<SiteList sites={summary.sites} />
						</div>
					)}
					{summary && section === "sites" && (
						<div className="mt-8">
							<SiteList sites={summary.sites} expanded />
						</div>
					)}
					{summary && section === "devices" && (
						<div className="mt-8 space-y-6">
							<ActivityTimeline
								summary={summary}
								devices={devices}
								start={start}
								end={end}
							/>
							<div className="grid gap-4 sm:grid-cols-2">
								{devices.map((device) => (
									<section
										key={device._id}
										className="rounded-2xl border border-stone-200 bg-white p-5"
									>
										<div className="flex items-center gap-3">
											<div className="grid size-10 place-items-center rounded-xl bg-stone-100">
												<Laptop2 className="size-4" />
											</div>
											<div>
												<h2 className="font-medium">{device.name}</h2>
												<p className="text-stone-500 text-xs">
													{device.browser} · {device.platform}
												</p>
											</div>
										</div>
										<p className="mt-5 font-semibold text-2xl tabular-nums">
											{formatDuration(
												summary.devices.find((item) => item.key === device._id)
													?.durationMs ?? 0,
												true,
											)}
										</p>
										<p className="mt-1 text-stone-500 text-xs">
											device time in this range
										</p>
									</section>
								))}
							</div>
						</div>
					)}
					{section === "settings" && (
						<div className="mt-8">
							<SettingsPanel devices={devices} />
						</div>
					)}
				</main>
			</div>
		</div>
	);
}
