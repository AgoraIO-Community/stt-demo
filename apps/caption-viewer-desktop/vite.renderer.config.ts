import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { resolveDesktopBranding } from "./branding.cjs";

const { productName } = resolveDesktopBranding();

export default defineConfig({
	base: "./",
	define: {
		__CAPTION_VIEWER_PRODUCT_NAME__: JSON.stringify(productName),
	},
	plugins: [
		react(),
		{
			name: "caption-viewer-product-title",
			transformIndexHtml: {
				order: "pre",
				handler: (html) =>
					html.replaceAll("__CAPTION_VIEWER_PRODUCT_NAME__", productName),
			},
		},
	],
	build: {
		outDir: "dist/renderer",
		emptyOutDir: true,
	},
	test: {
		environment: "jsdom",
	},
});
