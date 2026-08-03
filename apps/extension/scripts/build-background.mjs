import { resolve } from "node:path";
import { build } from "esbuild";

const target = process.argv[2];
if (target !== "chromium" && target !== "firefox") {
	throw new Error("Expected a browser target: chromium or firefox");
}

await build({
	entryPoints: [resolve("src/background.ts")],
	bundle: true,
	format: "iife",
	platform: "browser",
	target: target === "firefox" ? "firefox128" : "chrome120",
	outfile: resolve(`dist/${target}/background.js`),
	minify: true,
	sourcemap: true,
});
