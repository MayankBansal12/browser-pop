import { useCallback, useEffect, useState } from "react";
import { loadState, saveState, subscribeToState } from "./storage";
import type { ExtensionState } from "./types";

export function useExtensionState() {
	const [state, setState] = useState<ExtensionState | null>(null);

	useEffect(() => {
		let mounted = true;
		void loadState().then((loaded) => {
			if (mounted) setState(loaded);
		});
		const unsubscribe = subscribeToState((updated) => {
			if (mounted) setState(updated);
		});
		return () => {
			mounted = false;
			unsubscribe();
		};
	}, []);

	const updateState = useCallback(
		async (updater: (current: ExtensionState) => ExtensionState) => {
			if (!state) return;
			const next = updater(state);
			setState(next);
			await saveState(next);
		},
		[state],
	);

	return { state, updateState };
}
