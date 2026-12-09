import { defineConfig } from "vite";
import { resolveDesktopBranding } from "./branding.cjs";

const { productName } = resolveDesktopBranding();

export default defineConfig({
	define: {
		__CAPTION_VIEWER_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
		__CAPTION_VIEWER_PRODUCT_NAME__: JSON.stringify(productName),
	},
	ssr: {
		noExternal: ["ws"],
	},
	build: {
		ssr: true,
		target: "node22",
		outDir: "dist",
		emptyOutDir: false,
		rollupOptions: {
			input: {
				"main/main": "src/main/main.ts",
			},
			external: [
				"electron",
				"node:crypto",
				"node:http",
				"node:net",
				"node:path",
				"node:process",
				"node:url",
			],
			output: {
				entryFileNames: "[name].js",
			},
		},
	},
});
