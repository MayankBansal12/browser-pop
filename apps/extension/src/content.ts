import type { ExtensionState, FocusSession } from "./lib/types";

const HOST_ID = "browser-pop-focus-host";
const STATE_KEY = "browserPopState";
type BrowserGlobals = typeof globalThis & {
	browser?: typeof chrome;
	chrome?: typeof chrome;
	__browserPopFocusDock?: { refresh: () => Promise<void> };
};
const globals = globalThis as BrowserGlobals;
const candidate = globals.browser ?? globals.chrome;
const browserApi = candidate?.storage?.local ? candidate : null;
let timer: number | undefined;
let session: FocusSession | null = null;

function formatRemaining(endsAt: number) {
	const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function removeDock() {
	document.getElementById(HOST_ID)?.remove();
	if (timer) window.clearInterval(timer);
	timer = undefined;
}

function renderDock(nextSession: FocusSession | null) {
	session = nextSession;
	removeDock();
	if (!session || session.endsAt <= Date.now() || !document.documentElement)
		return;

	const host = document.createElement("div");
	host.id = HOST_ID;
	host.style.cssText =
		"all:initial;position:fixed;z-index:2147483647;left:50%;bottom:max(20px,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(360px,calc(100vw - 32px));font-family:'Avenir Next','Segoe UI',sans-serif;color:#2f3540;";
	const shadow = host.attachShadow({ mode: "closed" });
	shadow.innerHTML = `
		<style>
			*{box-sizing:border-box}
			.dock{position:relative;display:grid;grid-template-columns:76px minmax(0,1fr) 44px;align-items:center;min-height:58px;padding:7px;overflow:hidden;border-radius:16px;background:#e4e7ec;box-shadow:8px 8px 18px rgba(39,44,52,.28),-5px -5px 14px rgba(255,255,255,.92)}
			.time{display:grid;align-self:stretch;place-items:center;border-radius:11px;background:#e4e7ec;color:#2f3540;font-size:13px;font-weight:800;font-variant-numeric:tabular-nums;box-shadow:inset 3px 3px 6px #c2c5ca,inset -3px -3px 6px #fff}
			.copy{min-width:0;padding:8px 12px}
			.task{overflow:hidden;margin:0;color:#2f3540;font-size:13px;font-weight:750;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
			.finish{display:grid;place-items:center;width:34px;height:34px;border:0;border-radius:10px;background:#e4e7ec;color:#48505c;cursor:pointer;box-shadow:3px 3px 7px #c2c5ca,-3px -3px 7px #fff}
			.finish:active{box-shadow:inset 2px 2px 5px #c2c5ca,inset -2px -2px 5px #fff}.finish:focus-visible{outline:2px solid #475569;outline-offset:2px}
			.progress{position:absolute;right:16px;bottom:0;left:16px;height:3px;border-radius:999px;background:#475569;transform:scaleX(0);transform-origin:left}
			@media(max-width:420px){.dock{grid-template-columns:70px minmax(0,1fr) 42px}}
			@media(prefers-reduced-motion:reduce){*{transition:none!important}}
		</style>
		<div class="dock" role="timer" aria-label="BrowserPop focus session">
			<div class="progress"></div>
			<div class="time"></div>
			<div class="copy"><p class="task"></p></div>
			<button class="finish" type="button" aria-label="Finish focus session" title="Finish focus session">
				<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
			</button>
		</div>`;

	const time = shadow.querySelector<HTMLElement>(".time");
	const task = shadow.querySelector<HTMLElement>(".task");
	const progress = shadow.querySelector<HTMLElement>(".progress");
	const finish = shadow.querySelector<HTMLButtonElement>(".finish");
	if (!time || !task || !progress || !finish) return;
	task.textContent =
		session.task?.trim() || "Stay focused until the timer ends.";

	const update = () => {
		if (!session || session.endsAt <= Date.now()) return removeDock();
		time.textContent = formatRemaining(session.endsAt);
		const startedAt = session.startedAt ?? Date.now();
		const total = Math.max(1, session.endsAt - startedAt);
		const elapsed = Math.min(total, Math.max(0, Date.now() - startedAt));
		progress.style.transform = `scaleX(${elapsed / total})`;
	};
	finish.addEventListener("click", () => {
		const api = browserApi;
		if (!api) return;
		void api.storage.local.get(STATE_KEY).then((result) => {
			const state = result[STATE_KEY] as ExtensionState | undefined;
			if (state)
				return api.storage.local.set({
					[STATE_KEY]: { ...state, session: null },
				});
		});
	});

	document.documentElement.append(host);
	update();
	timer = window.setInterval(update, 1000);
}

async function refreshDock() {
	if (!browserApi) return;
	const result = await browserApi.storage.local.get(STATE_KEY);
	const state = result[STATE_KEY] as ExtensionState | undefined;
	renderDock(state?.session ?? null);
}

if (browserApi && !globals.__browserPopFocusDock) {
	globals.__browserPopFocusDock = { refresh: refreshDock };
	void refreshDock();
	browserApi.storage.onChanged.addListener((changes, areaName) => {
		if (areaName !== "local" || !changes[STATE_KEY]?.newValue) return;
		const state = changes[STATE_KEY].newValue as ExtensionState;
		renderDock(state.session);
	});
} else {
	void globals.__browserPopFocusDock?.refresh();
}
