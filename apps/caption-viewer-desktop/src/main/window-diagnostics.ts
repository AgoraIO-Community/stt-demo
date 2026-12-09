import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Rect } from "./settings-window";

type WindowSnapshot = {
	main: Rect | null;
	settings: Rect | null;
	alwaysOnTop: boolean;
	expanded: boolean;
};

type WindowEvent = WindowSnapshot & { at: string; action: string };

// Keep the last native window operations available even after an OS SIGKILL.
export function createWindowDiagnostics(
	filePath: string,
	build: Record<string, string | number>,
) {
	const events: WindowEvent[] = [];
	let timer: ReturnType<typeof setTimeout> | null = null;
	let warned = false;
	const flush = () => {
		if (timer) clearTimeout(timer);
		timer = null;
		try {
			mkdirSync(path.dirname(filePath), { recursive: true });
			const temporaryPath = `${filePath}.tmp`;
			writeFileSync(
				temporaryPath,
				JSON.stringify({ version: 1, build, events }, null, 2),
				"utf8",
			);
			renameSync(temporaryPath, filePath);
			return true;
		} catch (error) {
			if (!warned) {
				warned = true;
				console.warn("[window-diagnostics] Cannot save window context", error);
			}
			return false;
		}
	};
	return {
		record(action: string, snapshot: WindowSnapshot) {
			events.push({ at: new Date().toISOString(), action, ...snapshot });
			if (events.length > 32) events.shift();
			// A fixed interval bounds writes without postponing them during a long drag.
			if (!timer) {
				timer = setTimeout(flush, 250);
				timer.unref();
			}
		},
		flush,
	};
}
