import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const projectRoot = dirname(fileURLToPath(import.meta.url));
const isMonorepoWebApp = projectRoot.endsWith("/apps/web");

const config = defineConfig({
	envDir:
		process.env.STT_DEMO_ENV_DIR ??
		(isMonorepoWebApp ? resolve(projectRoot, "../..") : projectRoot),
	resolve: { tsconfigPaths: true },
	plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
});

export default config;
