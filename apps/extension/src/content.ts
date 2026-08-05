import type { ExtensionState, FocusSession } from "./lib/types";

const HOST_ID = "browser-pop-focus-host";
const STATE_KEY = "browserPopState";
const ISLAND_PREFS_KEY = "browserPopIslandPreferences";

type IslandPreferences = {
	hidden: boolean;
	hiddenSessionEndsAt?: number;
	minimizedSessionEndsAt?: number;
	position?: { x: number; y: number };
};

type BrowserGlobals = typeof globalThis & {
	browser?: typeof chrome;
	chrome?: typeof chrome;
	__browserPopFocusDock?: { refresh: () => Promise<void> };
};

const globals = globalThis as BrowserGlobals;
const candidate = globals.browser ?? globals.chrome;
const browserApi = candidate?.storage?.local ? candidate : null;
let timer: number | undefined;
let cleanupDock: (() => void) | undefined;
let session: FocusSession | null = null;
let lastMediaState: boolean | null = null;

function formatRemaining(endsAt: number) {
	const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	return hours > 0
		? `${hours}:${minutes.toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
		: `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function removeDock() {
	document.getElementById(HOST_ID)?.remove();
	cleanupDock?.();
	cleanupDock = undefined;
	if (timer) window.clearInterval(timer);
	timer = undefined;
}

async function loadIslandPreferences(): Promise<IslandPreferences> {
	if (!browserApi) return { hidden: false };
	const result = await browserApi.storage.local.get(ISLAND_PREFS_KEY);
	const stored = result[ISLAND_PREFS_KEY] as IslandPreferences | undefined;
	return { hidden: false, ...stored };
}

async function saveIslandPreferences(preferences: IslandPreferences) {
	await browserApi?.storage.local.set({ [ISLAND_PREFS_KEY]: preferences });
}

function mediaIsPlaying() {
	return Array.from(document.querySelectorAll("audio,video")).some(
		(element) => {
			const media = element as HTMLMediaElement;
			return !media.paused && !media.ended && media.readyState >= 2;
		},
	);
}

function reportMediaState() {
	if (!browserApi) return;
	const playing = mediaIsPlaying();
	if (playing === lastMediaState) return;
	lastMediaState = playing;
	void browserApi.runtime.sendMessage({ type: "MEDIA_STATE_CHANGED", playing });
}

async function renderDock(nextSession: FocusSession | null) {
	session = nextSession;
	removeDock();
	if (!session || session.endsAt <= Date.now() || !document.documentElement)
		return;
	const preferences = await loadIslandPreferences();
	if (
		preferences.hidden ||
		preferences.hiddenSessionEndsAt === session.endsAt ||
		!session ||
		session.endsAt <= Date.now()
	) {
		return;
	}
	let minimized = preferences.minimizedSessionEndsAt === session.endsAt;
	let normalizedPosition = preferences.position ?? { x: 0.5, y: 0.9 };

	const host = document.createElement("div");
	host.id = HOST_ID;
	host.style.cssText =
		"all:initial;position:fixed;z-index:2147483647;inset:0 auto auto 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#fff;touch-action:none;user-select:none;contain:layout style;";
	const shadow = host.attachShadow({ mode: "closed" });
	shadow.innerHTML = `
		<style>
			*{box-sizing:border-box}
			.island{display:grid;grid-template-columns:74px minmax(90px,1fr) 32px 32px 32px;align-items:center;gap:4px;width:min(388px,calc(100vw - 24px));min-height:52px;padding:6px;border:1px solid rgba(255,255,255,.12);border-radius:18px;background:rgba(24,26,30,.94);box-shadow:0 12px 38px rgba(0,0,0,.28),inset 0 1px rgba(255,255,255,.08);-webkit-backdrop-filter:blur(18px) saturate(140%);backdrop-filter:blur(18px) saturate(140%);cursor:default}
			.island.minimized{display:flex;width:auto;min-width:116px;min-height:42px;padding:5px;border-radius:999px}
			.time{display:grid;align-self:stretch;place-items:center;border-radius:12px;background:#f2ede4;color:#24262a;font-size:12px;font-weight:750;font-variant-numeric:tabular-nums;line-height:1}
			.minimized .time{min-width:72px;min-height:30px;padding:0 10px;border-radius:999px}
			.grab{min-width:0;padding:6px 8px;cursor:grab;touch-action:none}.grab:active{cursor:grabbing}
			.eyebrow{margin:0 0 2px;color:rgba(255,255,255,.55);font-size:9px;font-weight:700;text-transform:uppercase}
			.task{overflow:hidden;margin:0;color:#fff;font-size:12px;font-weight:650;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
			.icon{display:grid;place-items:center;width:30px;height:30px;padding:0;border:0;border-radius:10px;background:transparent;color:rgba(255,255,255,.68);cursor:pointer;transition:transform 140ms cubic-bezier(.23,1,.32,1),background-color 140ms ease,color 140ms ease}
			.icon:hover{background:rgba(255,255,255,.09);color:#fff}.icon:active{transform:scale(.94)}.icon:focus-visible{outline:2px solid #f2ede4;outline-offset:2px}
			.progress{position:absolute;right:18px;bottom:1px;left:18px;height:2px;overflow:hidden;border-radius:999px;background:rgba(255,255,255,.1)}
			.progress-fill{height:100%;background:#e6764f;transform:scaleX(0);transform-origin:left}
			.minimized .grab,.minimized .minimize,.minimized .hide,.minimized .finish,.minimized .progress{display:none}
			.expand{display:none}.minimized .expand{display:grid}
			@media(prefers-reduced-transparency:reduce){.island{background:#181a1e;-webkit-backdrop-filter:none;backdrop-filter:none}}
			@media(prefers-contrast:more){.island{border-color:#fff;background:#000}.icon{color:#fff}}
			@media(prefers-reduced-motion:reduce){.icon{transition:none}}
		</style>
		<div class="island${minimized ? " minimized" : ""}" role="timer" aria-label="BrowserPop focus session">
			<div class="progress"><div class="progress-fill"></div></div>
			<div class="time"></div>
			<div class="grab" aria-label="Drag to move focus timer">
				<p class="eyebrow">Focusing on</p><p class="task"></p>
			</div>
			<button class="icon minimize" type="button" aria-label="Minimize focus timer" title="Minimize">
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
			</button>
			<button class="icon hide" type="button" aria-label="Hide focus timer for this session" title="Hide for this session">
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 4.2A10.5 10.5 0 0 1 12 4c5 0 8.5 4 9.5 6-.4.9-1.1 2-2.1 3.1M6.6 6.6C4.5 8 3.2 10 2.5 11.5 3.5 13.5 7 17 12 17c1 0 2-.2 2.8-.5"/></svg>
			</button>
			<button class="icon finish" type="button" aria-label="Finish focus session" title="Finish session">
				<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
			</button>
			<button class="icon expand" type="button" aria-label="Expand focus timer" title="Expand">
				<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m8 10 4-4 4 4M8 14l4 4 4-4"/></svg>
			</button>
		</div>`;

	const island = shadow.querySelector<HTMLElement>(".island");
	const time = shadow.querySelector<HTMLElement>(".time");
	const task = shadow.querySelector<HTMLElement>(".task");
	const progress = shadow.querySelector<HTMLElement>(".progress-fill");
	const grab = shadow.querySelector<HTMLElement>(".grab");
	const finish = shadow.querySelector<HTMLButtonElement>(".finish");
	const minimize = shadow.querySelector<HTMLButtonElement>(".minimize");
	const hide = shadow.querySelector<HTMLButtonElement>(".hide");
	const expand = shadow.querySelector<HTMLButtonElement>(".expand");
	if (
		!island ||
		!time ||
		!task ||
		!progress ||
		!grab ||
		!finish ||
		!minimize ||
		!hide ||
		!expand
	)
		return;
	task.textContent = session.task?.trim() || "Focus session";

	let center = { x: 0, y: 0 };
	const applyPosition = (x: number, y: number) => {
		const rect = island.getBoundingClientRect();
		const halfWidth = rect.width / 2;
		const halfHeight = rect.height / 2;
		center = {
			x: Math.min(
				window.innerWidth - halfWidth - 12,
				Math.max(halfWidth + 12, x),
			),
			y: Math.min(
				window.innerHeight - halfHeight - 12,
				Math.max(halfHeight + 12, y),
			),
		};
		host.style.transform = `translate3d(${center.x - halfWidth}px,${center.y - halfHeight}px,0)`;
	};
	const applyNormalizedPosition = () =>
		applyPosition(
			normalizedPosition.x * window.innerWidth,
			normalizedPosition.y * window.innerHeight,
		);
	document.documentElement.append(host);
	applyNormalizedPosition();

	const update = () => {
		if (!session || session.endsAt <= Date.now()) return removeDock();
		time.textContent = formatRemaining(session.endsAt);
		const startedAt = session.startedAt ?? Date.now();
		const total = Math.max(1, session.endsAt - startedAt);
		const elapsed = Math.min(total, Math.max(0, Date.now() - startedAt));
		progress.style.transform = `scaleX(${elapsed / total})`;
	};
	const setMinimized = (next: boolean) => {
		minimized = next;
		island.classList.toggle("minimized", minimized);
		preferences.minimizedSessionEndsAt = minimized
			? session?.endsAt
			: undefined;
		void saveIslandPreferences(preferences);
		requestAnimationFrame(applyNormalizedPosition);
	};
	minimize.addEventListener("click", () => setMinimized(true));
	expand.addEventListener("click", () => setMinimized(false));
	hide.addEventListener("click", () => {
		preferences.hiddenSessionEndsAt = session?.endsAt;
		void saveIslandPreferences(preferences);
		removeDock();
	});
	finish.addEventListener("click", () => {
		if (!browserApi) return;
		void browserApi.storage.local.get(STATE_KEY).then((result) => {
			const state = result[STATE_KEY] as ExtensionState | undefined;
			if (state)
				return browserApi.storage.local.set({
					[STATE_KEY]: { ...state, session: null },
				});
		});
	});

	let drag: { pointerId: number; offsetX: number; offsetY: number } | null =
		null;
	const beginDrag = (event: PointerEvent) => {
		if (event.button !== 0 || drag) return;
		drag = {
			pointerId: event.pointerId,
			offsetX: event.clientX - center.x,
			offsetY: event.clientY - center.y,
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	};
	const moveDrag = (event: PointerEvent) => {
		if (!drag || drag.pointerId !== event.pointerId) return;
		applyPosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY);
	};
	const endDrag = (event: PointerEvent) => {
		if (!drag || drag.pointerId !== event.pointerId) return;
		drag = null;
		normalizedPosition = {
			x: center.x / window.innerWidth,
			y: center.y / window.innerHeight,
		};
		preferences.position = normalizedPosition;
		void saveIslandPreferences(preferences);
	};
	for (const handle of [grab, time]) {
		handle.addEventListener("pointerdown", beginDrag);
		handle.addEventListener("pointermove", moveDrag);
		handle.addEventListener("pointerup", endDrag);
		handle.addEventListener("pointercancel", endDrag);
	}
	window.addEventListener("resize", applyNormalizedPosition, { passive: true });
	cleanupDock = () =>
		window.removeEventListener("resize", applyNormalizedPosition);
	update();
	timer = window.setInterval(update, 1_000);
}

async function refreshDock() {
	if (!browserApi) return;
	const result = await browserApi.storage.local.get(STATE_KEY);
	const state = result[STATE_KEY] as ExtensionState | undefined;
	await renderDock(state?.session ?? null);
}

document.addEventListener("play", reportMediaState, true);
document.addEventListener("pause", reportMediaState, true);
document.addEventListener("ended", reportMediaState, true);
window.setTimeout(reportMediaState, 0);

if (window === window.top && browserApi && !globals.__browserPopFocusDock) {
	globals.__browserPopFocusDock = { refresh: refreshDock };
	void refreshDock();
	browserApi.storage.onChanged.addListener((changes, areaName) => {
		if (areaName !== "local") return;
		if (changes[STATE_KEY]?.newValue) {
			const state = changes[STATE_KEY].newValue as ExtensionState;
			void renderDock(state.session);
		} else if (changes[ISLAND_PREFS_KEY]) {
			void refreshDock();
		}
	});
} else if (window === window.top) {
	void globals.__browserPopFocusDock?.refresh();
}
