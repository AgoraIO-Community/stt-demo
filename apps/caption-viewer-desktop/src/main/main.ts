import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { env } from "node:process";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, clipboard, ipcMain, screen } from "electron";
import { parseConfig, serializeConfig } from "../renderer/config-file";
import { parseViewerSettings } from "../renderer/viewer-settings";
import { resolveAllowedOrigins } from "./allowed-origins";
import { exportViewerConfig } from "./export-config";
import {
	type CaptionLocalServer,
	type CaptionLocalServerStatus,
	createCaptionLocalServer,
} from "./local-server";
import { createSettingsWindow, SETTINGS_PANEL_WIDTH } from "./settings-window";
import { createCaptionWindow } from "./window";
import { createWindowDiagnostics } from "./window-diagnostics";
import { fitWindowToWorkArea } from "./window-preferences";

declare const __CAPTION_VIEWER_BUILD_TIME__: string;
declare const __CAPTION_VIEWER_PRODUCT_NAME__: string;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type LocalServerStatusPayload = {
	status: CaptionLocalServerStatus;
	port?: number;
	errorMessage?: string;
};

let captionWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let expandedRestoreBounds: Electron.Rectangle | null = null;
let viewerState: {
	settings: ReturnType<typeof parseViewerSettings>;
	languages: string[];
	sources?: string[];
} | null = null;
let localServer: CaptionLocalServer | null = null;
let localServerStatus: CaptionLocalServerStatus = "waiting";
let selectedChannelName: string | null = null;
let isQuitting = false;
let windowDiagnostics: ReturnType<typeof createWindowDiagnostics> | null = null;

const recordWindowActivity = (action: string, flush = false) => {
	const main =
		captionWindow && !captionWindow.isDestroyed() ? captionWindow : null;
	const settings =
		settingsWindow && !settingsWindow.isDestroyed() ? settingsWindow : null;
	windowDiagnostics?.record(action, {
		main: main?.getBounds() ?? null,
		settings: settings?.getBounds() ?? null,
		alwaysOnTop: main?.isAlwaysOnTop() ?? false,
		expanded: expandedRestoreBounds !== null,
	});
	if (flush) windowDiagnostics?.flush();
};

const getRendererUrl = () => {
	if (env.CAPTION_VIEWER_DEV_SERVER_URL) {
		return env.CAPTION_VIEWER_DEV_SERVER_URL;
	}

	return `file://${path.join(__dirname, "../renderer/index.html")}`;
};

const sendLocalServerStatus = (payload: LocalServerStatusPayload) => {
	captionWindow?.webContents.send("caption-local-server:status", payload);
};

const sendCurrentLocalServerStatus = (errorMessage?: string) => {
	sendLocalServerStatus({
		status: localServerStatus,
		port: localServer?.port,
		errorMessage,
	});
};

const preferencesPath = () =>
	path.join(app.getPath("userData"), "viewer-config-v1.json");
const getWindowPreferences = () => ({
	...(expandedRestoreBounds ??
		captionWindow?.getNormalBounds() ?? {
			x: 0,
			y: 0,
			width: 1120,
			height: 630,
		}),
	alwaysOnTop: captionWindow?.isAlwaysOnTop() ?? false,
});
const savePreferences = () => {
	if (!viewerState || !captionWindow || captionWindow.isDestroyed()) return;
	try {
		mkdirSync(app.getPath("userData"), { recursive: true });
		writeFileSync(
			preferencesPath(),
			serializeConfig(viewerState.settings, getWindowPreferences()),
			"utf8",
		);
	} catch {
		/* Read-only profiles continue in memory. */
	}
};
const applyWindowPreferences = (
	preferences: ReturnType<typeof getWindowPreferences>,
) => {
	if (!captionWindow) return;
	captionWindow.setBounds(
		fitWindowToWorkArea(
			preferences,
			screen.getDisplayMatching(preferences).workArea,
		),
	);
	captionWindow.setAlwaysOnTop(preferences.alwaysOnTop);
};

const isFullscreen = () => {
	if (!captionWindow) return false;
	if (captionWindow.isFullScreen() || captionWindow.isMaximized()) return true;
	const bounds = captionWindow.getBounds();
	const area = screen.getDisplayMatching(bounds).workArea;
	return (
		bounds.x === area.x &&
		bounds.y === area.y &&
		bounds.width === area.width - (settingsWindow ? SETTINGS_PANEL_WIDTH : 0) &&
		bounds.height === area.height
	);
};

const sendFullscreenState = () => {
	captionWindow?.webContents.send("window:fullscreen-changed", isFullscreen());
};

const createWindow = async () => {
	captionWindow = createCaptionWindow({
		shouldCloseImmediately: () => isQuitting,
	});
	try {
		const saved = parseConfig(readFileSync(preferencesPath(), "utf8"));
		viewerState = {
			settings: { ...saved.settings, opacity: 100 },
			languages: [],
		};
		applyWindowPreferences(saved.window);
	} catch {
		/* Missing or invalid config uses renderer defaults. */
	}
	captionWindow.on("moved", savePreferences);
	captionWindow.on("resized", savePreferences);
	captionWindow.on("move", () => {
		recordWindowActivity("main:move");
		captionWindow?.webContents.send("window:activity");
	});
	captionWindow.on("resize", () => {
		recordWindowActivity("main:resize");
		captionWindow?.webContents.send("window:activity");
		sendFullscreenState();
	});
	for (const event of [
		"enter-full-screen",
		"leave-full-screen",
		"maximize",
		"unmaximize",
	] as const) {
		captionWindow.on(event, sendFullscreenState);
	}
	for (const event of ["minimize", "restore", "close"] as const) {
		captionWindow.on(event, () => recordWindowActivity(`main:${event}`, true));
	}
	captionWindow.on("always-on-top-changed", () =>
		recordWindowActivity("main:pin-changed"),
	);
	recordWindowActivity("main:created");
	await captionWindow.loadURL(getRendererUrl());
	sendCurrentLocalServerStatus();

	captionWindow.on("closed", () => {
		captionWindow = null;
		expandedRestoreBounds = null;
	});
};

const startLocalServer = async () => {
	localServer = await createCaptionLocalServer({
		allowedOrigins: resolveAllowedOrigins(
			process.env.CAPTION_VIEWER_ALLOWED_ORIGINS,
		),
		onMessage: (message) => {
			if (!selectedChannelName || message.channelName !== selectedChannelName) {
				return;
			}
			captionWindow?.webContents.send("caption-local-server:message", message);
		},
		onStatusChange: (status) => {
			localServerStatus = status;
			sendCurrentLocalServerStatus();
		},
		getExpectedChannelName: () => selectedChannelName,
	});

	sendCurrentLocalServerStatus();
};

const toggleWorkAreaExpansion = () => {
	if (!captionWindow) return false;
	recordWindowActivity("window:expand-toggle", true);
	const current = captionWindow.getBounds();
	const area = screen.getDisplayMatching(current).workArea;
	const expandedWidth =
		area.width - (settingsWindow ? SETTINGS_PANEL_WIDTH : 0);
	const alreadyExpanded =
		current.x === area.x &&
		current.y === area.y &&
		current.width === expandedWidth &&
		current.height === area.height;
	if (expandedRestoreBounds || alreadyExpanded || captionWindow.isMaximized()) {
		const width = Math.min(
			1120,
			expandedWidth,
			Math.max(640, Math.floor(expandedWidth * 0.8)),
		);
		const height = Math.min(
			630,
			area.height,
			Math.max(360, Math.floor(area.height * 0.8)),
		);
		const restore = expandedRestoreBounds ?? {
			x: area.x + Math.round((expandedWidth - width) / 2),
			y: area.y + Math.round((area.height - height) / 2),
			width,
			height,
		};
		if (captionWindow.isMaximized()) captionWindow.unmaximize();
		expandedRestoreBounds = null;
		captionWindow.setBounds(restore);
		return false;
	}
	expandedRestoreBounds = current;
	captionWindow.setBounds({
		...area,
		width: area.width - (settingsWindow ? SETTINGS_PANEL_WIDTH : 0),
	});
	return true;
};

const registerIpcHandlers = () => {
	ipcMain.handle("config:export", async (event) => {
		const parent = BrowserWindow.fromWebContents(event.sender);
		if (!parent) throw new Error("配置窗口不可用");
		return exportViewerConfig(
			serializeConfig(
				viewerState?.settings ?? parseViewerSettings(null),
				getWindowPreferences(),
			),
			parent,
		);
	});
	ipcMain.handle("config:import", (_event, text: string) => {
		const config = parseConfig(text);
		applyWindowPreferences(config.window);
		viewerState = {
			settings: config.settings,
			languages: viewerState?.languages ?? [],
			sources: viewerState?.sources ?? [],
		};
		captionWindow?.webContents.send("settings:changed", viewerState);
		settingsWindow?.webContents.send("settings:changed", viewerState);
		savePreferences();
		return { imported: true };
	});
	ipcMain.handle("settings:open", () => {
		recordWindowActivity("settings:open", true);
		if (!captionWindow) return;
		if (!settingsWindow) {
			settingsWindow = createSettingsWindow(
				captionWindow,
				getRendererUrl(),
				() => {
					settingsWindow = null;
					captionWindow?.webContents.send("settings:open-state", false);
				},
			);
			settingsWindow.on("move", () => recordWindowActivity("settings:move"));
			settingsWindow.once("ready-to-show", () =>
				recordWindowActivity("settings:ready"),
			);
		} else settingsWindow.show();
		captionWindow.webContents.send("settings:open-state", true);
	});
	ipcMain.handle("settings:close", () => {
		recordWindowActivity("settings:close", true);
		settingsWindow?.close();
	});
	ipcMain.handle("settings:get", () => viewerState);
	ipcMain.handle("settings:update", (event, value: unknown) => {
		if (
			!value ||
			typeof value !== "object" ||
			!("settings" in value) ||
			!("languages" in value)
		)
			return;
		const next = {
			settings: parseViewerSettings(JSON.stringify(value.settings)),
			sources:
				"sources" in value && Array.isArray(value.sources)
					? value.sources.filter((v): v is string => typeof v === "string")
					: [],
			languages: Array.isArray(value.languages)
				? value.languages.filter((v): v is string => typeof v === "string")
				: [],
		};
		if (JSON.stringify(next) === JSON.stringify(viewerState)) return;
		viewerState = next;
		savePreferences();
		for (const window of [captionWindow, settingsWindow]) {
			if (window && window.webContents !== event.sender)
				window.webContents.send("settings:changed", next);
		}
	});
	ipcMain.handle("window:chrome-visible", (_event, visible: boolean) => {
		recordWindowActivity(visible ? "window:chrome-show" : "window:chrome-hide");
		if (process.platform === "darwin")
			captionWindow?.setWindowButtonVisibility(
				// Keep native controls enabled; macOS owns their fullscreen reveal.
				Boolean(visible) || isFullscreen(),
			);
	});
	ipcMain.handle("window:minimize", () => {
		if (!captionWindow) {
			return { minimized: false };
		}

		captionWindow.minimize();
		return { minimized: true };
	});

	ipcMain.handle("window:toggle-maximize", () => ({
		maximized: toggleWorkAreaExpansion(),
	}));
	ipcMain.handle("window:toggle-fullscreen", () => {
		if (captionWindow?.isFullScreen()) {
			captionWindow.setFullScreen(false);
			return { fullscreen: false };
		}
		const fullscreen = toggleWorkAreaExpansion();
		sendFullscreenState();
		return { fullscreen };
	});
	ipcMain.handle("window:close", () => {
		if (!captionWindow) {
			return { closed: false };
		}

		captionWindow.close();
		return { closed: true };
	});

	ipcMain.handle("window:set-always-on-top", (_event, enabled: boolean) => {
		if (!captionWindow) {
			return { enabled: false };
		}

		recordWindowActivity(enabled ? "window:pin" : "window:unpin", true);
		captionWindow.setAlwaysOnTop(Boolean(enabled));
		savePreferences();
		return { enabled: captionWindow.isAlwaysOnTop() };
	});

	ipcMain.handle("app:get-info", () => ({
		name: __CAPTION_VIEWER_PRODUCT_NAME__,
		version: app.getVersion(),
		platform: process.platform,
		serverPort: localServer?.port,
		serverStatus: localServerStatus,
		buildTime: __CAPTION_VIEWER_BUILD_TIME__,
		alwaysOnTop: captionWindow?.isAlwaysOnTop() ?? false,
		fullscreen: isFullscreen(),
	}));

	ipcMain.handle("app:check-for-updates", () => ({
		available: false,
		message: "当前版本已是最新",
	}));

	ipcMain.handle("clipboard:write-text", (_event, text: string) => {
		clipboard.writeText(text);
		return { copied: true };
	});

	ipcMain.handle(
		"caption-local-server:set-channel",
		async (_event, channelName: string) => {
			const trimmedChannelName = channelName.trim();
			// A recreated renderer needs a fresh handshake, even for the same room.
			selectedChannelName = null;
			await localServer?.disconnectClients();
			selectedChannelName = trimmedChannelName || null;
			return { channelName: selectedChannelName };
		},
	);

	ipcMain.handle("caption-local-server:disconnect-channel", async () => {
		selectedChannelName = null;
		await localServer?.disconnectClients();
		localServerStatus = "waiting";
		sendCurrentLocalServerStatus();
		return { disconnected: true };
	});
};

registerIpcHandlers();

app.setName(__CAPTION_VIEWER_PRODUCT_NAME__);

app.whenReady().then(async () => {
	windowDiagnostics = createWindowDiagnostics(
		path.join(
			app.getPath("userData"),
			`window-diagnostics-${Date.now()}-${process.pid}.json`,
		),
		{
			buildTime: __CAPTION_VIEWER_BUILD_TIME__,
			appVersion: app.getVersion(),
			electron: process.versions.electron,
			os: process.getSystemVersion(),
			platform: process.platform,
			arch: process.arch,
			pid: process.pid,
		},
	);
	await createWindow();

	try {
		await startLocalServer();
	} catch (error) {
		localServerStatus = "reconnecting";
		sendCurrentLocalServerStatus(
			error instanceof Error ? error.message : "Failed to start local server.",
		);
	}

	app.on("activate", async () => {
		if (BrowserWindow.getAllWindows().length === 0) {
			await createWindow();
		}
	});
});

app.on("before-quit", async () => {
	recordWindowActivity("app:quit", true);
	isQuitting = true;
	if (localServer) {
		await localServer.close();
		localServer = null;
	}
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") {
		app.quit();
	}
});
