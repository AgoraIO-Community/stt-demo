import { defineConfig } from "vite";

export default defineConfig({
	build: {
		outDir: "dist",
		emptyOutDir: false,
		rollupOptions: {
			input: "src/preload/index.ts",
			external: ["electron"],
			output: {
				format: "cjs",
				entryFileNames: "preload/index.cjs",
			},
		},
	},
});
