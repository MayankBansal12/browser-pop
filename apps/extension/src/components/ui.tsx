import { AlertDialog } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export function Brand({ compact = false }: { compact?: boolean }) {
	return (
		<div className="flex items-center gap-3">
			<div className="neu-inset relative grid size-9 place-items-center overflow-hidden rounded-xl font-bold text-slate-700">
				<span aria-hidden="true">B</span>
			</div>
			<div>
				<p
					className={cn(
						"font-bold font-display leading-none",
						compact ? "text-xl" : "text-2xl",
					)}
				>
					BrowserPop
				</p>
			</div>
		</div>
	);
}

export function Switch({
	checked,
	onChange,
	label,
}: {
	checked: boolean;
	onChange: (checked: boolean) => void;
	label: string;
}) {
	return (
		<label className="inline-flex min-h-11 cursor-pointer items-center gap-3">
			<span className="relative inline-flex h-6 w-11 items-center">
				<input
					type="checkbox"
					className="peer sr-only"
					checked={checked}
					onChange={(event) => onChange(event.target.checked)}
				/>
				<span className="absolute inset-0 rounded-full bg-[#e4e7ec] [box-shadow:inset_2px_2px_5px_#c2c5ca,inset_-2px_-2px_5px_#ffffff] peer-checked:bg-slate-600 peer-focus-visible:outline-2 peer-focus-visible:outline-slate-700 peer-focus-visible:outline-offset-2" />
				<span className="relative ml-1 size-4 rounded-full bg-[#e4e7ec] shadow-sm transition-transform duration-150 peer-checked:translate-x-5 motion-reduce:transition-none" />
			</span>
			<span className="font-semibold text-sm">{label}</span>
		</label>
	);
}

export function EmptyState({ children }: { children: ReactNode }) {
	return (
		<div className="neu-inset rounded-xl px-5 py-8 text-center text-slate-500 text-sm">
			{children}
		</div>
	);
}

export function ConfirmDialog({
	trigger,
	title,
	description,
	confirmLabel = "Remove",
	onConfirm,
}: {
	trigger: ReactNode;
	title: string;
	description: string;
	confirmLabel?: string;
	onConfirm: () => void;
}) {
	return (
		<AlertDialog.Root>
			<AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
			<AlertDialog.Portal>
				<AlertDialog.Overlay className="fixed inset-0 z-40 bg-slate-950/60" />
				<AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-[#e4e7ec] p-6 shadow-xl">
					<AlertDialog.Title className="text-balance font-bold font-display text-2xl">
						{title}
					</AlertDialog.Title>
					<AlertDialog.Description className="mt-2 text-pretty text-sm text-stone-600 leading-6">
						{description}
					</AlertDialog.Description>
					<div className="mt-6 flex justify-end gap-3">
						<AlertDialog.Cancel asChild>
							<button type="button" className="button-secondary">
								Cancel
							</button>
						</AlertDialog.Cancel>
						<AlertDialog.Action asChild>
							<button
								type="button"
								className="button-danger"
								onClick={onConfirm}
							>
								{confirmLabel}
							</button>
						</AlertDialog.Action>
					</div>
				</AlertDialog.Content>
			</AlertDialog.Portal>
		</AlertDialog.Root>
	);
}

export function LoadingPanel() {
	return (
		<div
			className="space-y-4 p-6"
			role="status"
			aria-label="Loading BrowserPop"
		>
			<div className="h-8 w-40 animate-pulse rounded bg-stone-200 motion-reduce:animate-none" />
			<div className="h-28 animate-pulse rounded-xl bg-stone-200 motion-reduce:animate-none" />
			<div className="h-20 animate-pulse rounded-xl bg-stone-200 motion-reduce:animate-none" />
		</div>
	);
}
