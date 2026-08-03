import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

type BrowserTarget = "chromium" | "firefox";

function manifestPlugin(target: BrowserTarget): Plugin {
	return {
		name: "browser-pop-manifest",
		generateBundle() {
			const manifestPath = resolve(
				import.meta.dirname,
				`manifest.${target}.json`,
			);
			this.emitFile({
				type: "asset",
				fileName: "manifest.json",
				source: readFileSync(manifestPath, "utf8"),
			});
		},
	};
}

export default defineConfig(({ mode }) => {
	const target: BrowserTarget = mode === "firefox" ? "firefox" : "chromium";

	return {
		plugins: [react(), tailwindcss(), manifestPlugin(target)],
		publicDir: "public",
		build: {
			outDir: `dist/${target}`,
			emptyOutDir: true,
			rollupOptions: {
				input: {
					popup: resolve(import.meta.dirname, "popup.html"),
					options: resolve(import.meta.dirname, "options.html"),
					blocked: resolve(import.meta.dirname, "blocked.html"),
					content: resolve(import.meta.dirname, "src/content.ts"),
				},
				output: {
					entryFileNames: (chunkInfo) =>
						chunkInfo.name === "content"
							? "content.js"
							: "assets/[name]-[hash].js",
					chunkFileNames: "assets/[name]-[hash].js",
					assetFileNames: "assets/[name]-[hash][extname]",
				},
			},
		},
	};
});
