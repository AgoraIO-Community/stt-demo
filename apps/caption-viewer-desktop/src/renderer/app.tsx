import {
	type CSSProperties,
	useEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from "react";
import { createRoot } from "react-dom/client";
import type {
	PluginCaptionUpsertMessage,
	PluginSessionSnapshotMessage,
	PluginWebToDesktopMessage,
} from "../protocol/plugin-protocol";
import { CaptionGrid } from "./caption-grid";
import {
	type CaptionViewerSettings,
	type CaptionViewportState,
	fillSameLanguageTranslations,
	removeCaptionLine,
	resetCaptionViewport,
	upsertCaptionLine,
} from "./caption-store";
import { CaptionWindow } from "./caption-window";
import { CaptionWorkspace } from "./caption-workspace";
import { ConnectScreen } from "./connect-screen";
import { transitionConnection } from "./connection-state";
import { DisconnectDialog } from "./disconnect-dialog";
import { parseQrSettings } from "./qr-settings";
import { SettingsMenu } from "./settings-menu";
import { SettingsPanelApp } from "./settings-panel-app";
import { getCaptionViewerSkin } from "./skins";
import { Toolbar, type ToolbarOverlay, ViewerActions } from "./toolbar";
import { useChromeVisibility } from "./use-chrome-visibility";
import {
	CAPTION_VIEWER_SETTINGS_STORAGE_KEY,
	parseViewerSettings,
	resolveViewerSettings,
	serializeViewerSettings,
} from "./viewer-settings";
import { WindowControls } from "./window-controls";

type CaptionLocalServerStatus = "waiting" | "connected" | "reconnecting";

type AppInfo = {
	name: string;
	version: string;
	platform: NodeJS.Platform;
	serverPort?: number;
	serverStatus: CaptionLocalServerStatus;
	buildTime: string;
	alwaysOnTop: boolean;
	fullscreen?: boolean;
};

type CaptionViewerApi = {
	setChromeVisible: (visible: boolean) => Promise<void>;
	onWindowActivity: (callback: () => void) => () => void;
	exportConfig: () => Promise<
		{ canceled: true } | { canceled: false; filePath: string }
	>;
	importConfig: (text: string) => Promise<{ imported: boolean }>;
	openSettings: () => Promise<void>;
	closeSettings: () => Promise<void>;
	getSettings: () => Promise<{
		settings: CaptionViewerSettings;
		languages: string[];
		sources?: string[];
	} | null>;
	updateSettings: (value: {
		settings: CaptionViewerSettings;
		languages: string[];
		sources?: string[];
	}) => Promise<void>;
	onSettingsChange: (
		callback: (value: {
			settings: CaptionViewerSettings;
			languages: string[];
			sources?: string[];
		}) => void,
	) => () => void;
	onSettingsOpenChange: (callback: (value: boolean) => void) => () => void;
	toggleMaximize: () => Promise<{ maximized: boolean }>;
	toggleFullscreen: () => Promise<{ fullscreen: boolean }>;
	onFullscreenChange: (callback: (value: boolean) => void) => () => void;
	minimizeWindow: () => Promise<{ minimized: boolean }>;
	closeWindow: () => Promise<{ closed: boolean }>;
	setAlwaysOnTop: (enabled: boolean) => Promise<{ enabled: boolean }>;
	getAppInfo: () => Promise<AppInfo>;
	checkForUpdates: () => Promise<{ available: boolean; message: string }>;
	copyText: (text: string) => Promise<{ copied: boolean }>;
	setChannelName: (
		channelName: string,
	) => Promise<{ channelName: string | null }>;
	disconnectChannel: () => Promise<{ disconnected: boolean }>;
	onLocalServerStatus: (
		callback: (payload: LocalServerStatusPayload) => void,
	) => () => void;
	onLocalServerMessage: (
		callback: (payload: PluginWebToDesktopMessage) => void,
	) => () => void;
};

type LocalServerStatusPayload = {
	status: CaptionLocalServerStatus;
	port?: number;
	errorMessage?: string;
};

declare global {
	interface Window {
		captionViewer?: CaptionViewerApi;
	}
}

declare const __CAPTION_VIEWER_PRODUCT_NAME__: string;

const DEFAULT_APP_INFO: AppInfo = {
	name: __CAPTION_VIEWER_PRODUCT_NAME__,
	version: "0.0.0",
	platform: "darwin",
	serverStatus: "waiting",
	buildTime: "开发版本",
	alwaysOnTop: false,
};

function App() {
	const [appInfo, setAppInfo] = useState<AppInfo>(DEFAULT_APP_INFO);
	const [channelName, setChannelName] = useState("");
	const [connection, dispatchConnection] = useReducer(
		transitionConnection,
		"idle",
	);
	const selectedRoom = useRef("");
	const [connectionError, setConnectionError] = useState("");
	const [settingsHydrated, setSettingsHydrated] = useState(
		!window.captionViewer,
	);
	const [settings, setSettings] = useState<CaptionViewerSettings>(() => ({
		...parseViewerSettings(
			typeof window === "undefined"
				? null
				: window.localStorage.getItem(CAPTION_VIEWER_SETTINGS_STORAGE_KEY),
		),
		opacity: 100,
	}));
	const settingsRef = useRef(settings);
	settingsRef.current = settings;
	const [sessionSnapshot, setSessionSnapshot] =
		useState<PluginSessionSnapshotMessage | null>(null);
	const [captionLines, setCaptionLines] = useState<
		PluginCaptionUpsertMessage[]
	>([]);
	const [viewport, setViewport] =
		useState<CaptionViewportState>(resetCaptionViewport);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [isPinned, setIsPinned] = useState(false);
	const [isFullscreen, setIsFullscreen] = useState(false);
	const [openOverlay, setOpenOverlay] = useState<ToolbarOverlay | null>(null);
	const [isDisconnectDialogOpen, setIsDisconnectDialogOpen] = useState(false);
	const chromeVisible = useChromeVisibility(
		settingsOpen ||
			Boolean(openOverlay) ||
			isDisconnectDialogOpen ||
			connection === "idle" ||
			connection === "connecting" ||
			connection === "failed",
	);
	const settingsPopoverRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		void window.captionViewer?.setChromeVisible(chromeVisible || isFullscreen);
	}, [chromeVisible, isFullscreen]);

	useEffect(() => {
		const unsubscribe =
			window.captionViewer?.onFullscreenChange(setIsFullscreen);
		const handleKeyDown = (event: KeyboardEvent) => {
			if (
				event.key === "Escape" &&
				isFullscreen &&
				!settingsOpen &&
				!openOverlay &&
				!isDisconnectDialogOpen
			) {
				void window.captionViewer?.toggleFullscreen();
			}
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => {
			unsubscribe?.();
			window.removeEventListener("keydown", handleKeyDown);
		};
	}, [isFullscreen, settingsOpen, openOverlay, isDisconnectDialogOpen]);

	useEffect(() => {
		void window.captionViewer
			?.getSettings()
			.then((value) => {
				if (value) setSettings(value.settings);
			})
			.finally(() => setSettingsHydrated(true));
		void window.captionViewer?.getAppInfo().then((info) => {
			setAppInfo(info);
			setIsPinned(info.alwaysOnTop);
			setIsFullscreen(info.fullscreen ?? false);
		});
		const unsubscribeStatus = window.captionViewer?.onLocalServerStatus(
			(payload) => {
				if (payload.errorMessage) {
					setConnectionError(payload.errorMessage);
					dispatchConnection("failed");
				} else if (selectedRoom.current)
					dispatchConnection(
						payload.status === "connected" ? "connected" : "lost",
					);
				setAppInfo((current) => ({
					...current,
					serverPort: payload.port,
					serverStatus: payload.status,
				}));
			},
		);
		const unsubscribeMessage = window.captionViewer?.onLocalServerMessage(
			(message) => {
				if (
					!selectedRoom.current ||
					message.channelName !== selectedRoom.current
				)
					return;
				if (message.type === "hello") dispatchConnection("connected");
				if (message.type === "session:snapshot") {
					setSessionSnapshot(message);
					setChannelName(message.channelName);
					setSettings((current) =>
						resolveViewerSettings({
							persisted: current,
							targetLanguages: message.targetLanguages,
							sessionActiveLanguage: message.activeTargetLanguage,
						}),
					);
					return;
				}
				if (message.type === "caption:upsert") {
					dispatchConnection("caption");
					setCaptionLines((currentLines) =>
						upsertCaptionLine(currentLines, message),
					);
					setViewport((current) =>
						current.autoFollow
							? current
							: { ...current, newCaptionCount: current.newCaptionCount + 1 },
					);
					return;
				}
				if (message.type === "caption:remove") {
					setCaptionLines((currentLines) =>
						removeCaptionLine(currentLines, message.lineId),
					);
					return;
				}
				if (message.type === "caption:clear") {
					setCaptionLines([]);
					setViewport(resetCaptionViewport());
					if (message.reason === "session-ended") {
						setSessionSnapshot(null);
						selectedRoom.current = "";
						dispatchConnection("ended");
						void window.captionViewer?.disconnectChannel();
					}
				}
			},
		);
		return () => {
			unsubscribeStatus?.();
			unsubscribeMessage?.();
		};
	}, []);

	useEffect(() => {
		const unsubscribe = window.captionViewer?.onSettingsChange((value) => {
			setSettings(value.settings);
			void window.captionViewer
				?.getAppInfo()
				.then((info) => setIsPinned(info.alwaysOnTop));
		});
		const unsubscribeOpen =
			window.captionViewer?.onSettingsOpenChange(setSettingsOpen);
		return () => {
			unsubscribe?.();
			unsubscribeOpen?.();
		};
	}, []);

	useEffect(() => {
		if (!settingsHydrated) return;
		window.localStorage.setItem(
			CAPTION_VIEWER_SETTINGS_STORAGE_KEY,
			serializeViewerSettings(settings),
		);
	}, [settings, settingsHydrated]);

	useEffect(() => {
		if (!settingsHydrated) return;
		void window.captionViewer?.updateSettings({
			settings: settingsRef.current,
			languages: sessionSnapshot?.targetLanguages ?? [],
			sources: sessionSnapshot?.sourceLanguages ?? [],
		});
	}, [
		sessionSnapshot?.targetLanguages,
		sessionSnapshot?.sourceLanguages,
		settingsHydrated,
	]);

	useEffect(() => {
		if (!openOverlay) {
			return;
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpenOverlay(null);
			}
		};
		const handlePointerDown = (event: PointerEvent) => {
			if (
				openOverlay === "settings" &&
				!settingsPopoverRef.current?.contains(event.target as Node)
			) {
				setOpenOverlay(null);
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("pointerdown", handlePointerDown);
		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [openOverlay]);

	const targetLanguages = sessionSnapshot?.targetLanguages ?? [];
	const displayCaptionLines = useMemo(
		() =>
			fillSameLanguageTranslations(
				captionLines,
				sessionSnapshot?.sourceLanguages ?? [],
				sessionSnapshot?.targetLanguages ?? [],
			),
		[
			captionLines,
			sessionSnapshot?.sourceLanguages,
			sessionSnapshot?.targetLanguages,
		],
	);

	const activeSkin = getCaptionViewerSkin(settings.skin);
	const windowStyle = useMemo(
		() =>
			({
				"--viewer-opacity": String(settings.opacity / 100),
			}) as CSSProperties,
		[settings.opacity],
	);

	useEffect(() => {
		if (connection !== "connecting") return;
		const timer = window.setTimeout(() => {
			selectedRoom.current = "";
			void window.captionViewer?.disconnectChannel();
			setConnectionError(
				"未找到同名 Web 房间，请确认 Web 对话已开启且房间名完全一致。",
			);
			dispatchConnection("failed");
		}, 15000);
		return () => window.clearTimeout(timer);
	}, [connection]);

	const handleConnect = async (nextChannelName: string) => {
		if (connection === "connecting") return;
		selectedRoom.current = nextChannelName;
		setChannelName(nextChannelName);
		setConnectionError("");
		setSessionSnapshot(null);
		setCaptionLines([]);
		setViewport(resetCaptionViewport());
		dispatchConnection("connect");
		try {
			if (!window.captionViewer)
				throw new Error("本机字幕服务不可用，请在桌面插件中连接。");
			await window.captionViewer.setChannelName(nextChannelName);
		} catch (error) {
			selectedRoom.current = "";
			setConnectionError(error instanceof Error ? error.message : "连接失败");
			dispatchConnection("failed");
		}
	};

	const handleSettingsChange = (nextSettings: CaptionViewerSettings) => {
		if (nextSettings.displayRows !== settings.displayRows) {
			setViewport(resetCaptionViewport());
		}
		setSettings(nextSettings);
		void window.captionViewer?.updateSettings({
			settings: nextSettings,
			languages: sessionSnapshot?.targetLanguages ?? [],
			sources: sessionSnapshot?.sourceLanguages ?? [],
		});
		setSessionSnapshot((current) =>
			current
				? {
						...current,
						activeTargetLanguage: nextSettings.activeTargetLanguage,
						contentMode: nextSettings.contentMode,
						displayRows: nextSettings.displayRows,
					}
				: current,
		);
	};

	const handlePinChange = async (enabled: boolean) => {
		const result = await window.captionViewer?.setAlwaysOnTop(enabled);
		setIsPinned(result?.enabled ?? enabled);
	};

	const handleDisconnectRequest = () => {
		setOpenOverlay(null);
		setIsDisconnectDialogOpen(true);
	};

	const handleDisconnect = async () => {
		const result = await window.captionViewer?.disconnectChannel();
		if (!result?.disconnected) {
			throw new Error("Failed to disconnect the current channel.");
		}

		selectedRoom.current = "";
		dispatchConnection("disconnect");
		setChannelName("");
		setSessionSnapshot(null);
		setCaptionLines([]);
		setViewport(resetCaptionViewport());
		setOpenOverlay(null);
		setIsDisconnectDialogOpen(false);
		setAppInfo((current) => ({ ...current, serverStatus: "waiting" }));
	};
	const handleWindowMinimize = () => {
		void window.captionViewer?.minimizeWindow();
	};
	const handleWindowClose = () => {
		void window.captionViewer?.closeWindow();
	};

	if (
		connection === "idle" ||
		connection === "connecting" ||
		connection === "failed"
	) {
		return (
			<div
				className={`caption-viewer-root skin-default platform-${appInfo.platform}`}
				style={windowStyle}
			>
				<CaptionWorkspace
					settings={parseQrSettings(settings.qr)}
					onChange={(qr) => handleSettingsChange({ ...settings, qr })}
				>
					<ConnectScreen
						platform={appInfo.platform}
						windowTitle={appInfo.name}
						connecting={connection === "connecting"}
						errorMessage={connectionError}
						serverPort={appInfo.serverPort}
						serverStatus={appInfo.serverStatus}
						onOpenSettings={() => void window.captionViewer?.openSettings()}
						onConnect={handleConnect}
						onWindowMinimize={handleWindowMinimize}
						onWindowClose={handleWindowClose}
						onWindowMaximize={() => void window.captionViewer?.toggleMaximize()}
					/>
				</CaptionWorkspace>
			</div>
		);
	}

	return (
		<div
			className={`caption-viewer-root ${activeSkin.windowClassName} platform-${appInfo.platform}`}
			data-chrome-visible={chromeVisible}
			data-fullscreen={isFullscreen}
			style={windowStyle}
		>
			<header className="viewer-titlebar">
				<div className="window-drag-region">
					<span className="window-title">
						{appInfo.name === "声网实时转录翻译"
							? `${appInfo.name}·Real-time translation`
							: appInfo.name}
					</span>
				</div>
				<ViewerActions
					isPinned={isPinned}
					settingsOpen={settingsOpen}
					onPinChange={handlePinChange}
					onSettingsToggle={() =>
						void (settingsOpen
							? window.captionViewer?.closeSettings()
							: window.captionViewer?.openSettings())
					}
				/>
				<WindowControls
					platform={appInfo.platform}
					onMinimize={handleWindowMinimize}
					onClose={handleWindowClose}
					onMaximize={() => void window.captionViewer?.toggleMaximize()}
				/>
			</header>

			<div className="viewer-shell">
				<Toolbar
					compact
					onFullscreen={() => void window.captionViewer?.toggleFullscreen()}
					settings={settings}
					targetLanguages={targetLanguages}
					isPinned={isPinned}
					openOverlay={settingsOpen ? "settings" : openOverlay}
					onSettingsChange={handleSettingsChange}
					onPinChange={handlePinChange}
					onOpenOverlayChange={(overlay) => {
						if (overlay === "settings")
							void window.captionViewer?.openSettings();
						else if (settingsOpen) void window.captionViewer?.closeSettings();
						else setOpenOverlay(overlay);
					}}
					onDisconnectRequest={handleDisconnectRequest}
				/>

				<CaptionWorkspace
					settings={parseQrSettings(settings.qr)}
					link={
						connection === "ended" ? undefined : sessionSnapshot?.viewerLink
					}
					onChange={(qr) => handleSettingsChange({ ...settings, qr })}
				>
					{connection === "ended" ? (
						<section className="connection-state-card" aria-live="polite">
							<h2>房间已结束</h2>
							<p>本次实时字幕接收已停止。</p>
							<button type="button" onClick={handleDisconnect}>
								返回连接页
							</button>
						</section>
					) : settings.layoutMode === "grid" ? (
						<CaptionGrid
							lines={displayCaptionLines}
							settings={settings}
							languages={targetLanguages}
							sourceLanguages={sessionSnapshot?.sourceLanguages}
						/>
					) : (
						<CaptionWindow
							lines={displayCaptionLines}
							settings={settings}
							serverStatus={
								connection === "reconnecting"
									? "reconnecting"
									: appInfo.serverStatus
							}
							viewport={viewport}
							onViewportChange={setViewport}
						/>
					)}
				</CaptionWorkspace>
				{openOverlay === "settings" ? (
					<SettingsMenu
						api={window.captionViewer}
						appInfo={appInfo}
						buildTime={appInfo.buildTime}
						channelName={channelName}
						onClose={() => setOpenOverlay(null)}
						rootRef={settingsPopoverRef}
					/>
				) : null}

				{isDisconnectDialogOpen ? (
					<DisconnectDialog
						onCancel={() => setIsDisconnectDialogOpen(false)}
						onConfirm={handleDisconnect}
					/>
				) : null}
			</div>
		</div>
	);
}

const rootElement = document.getElementById("root");
if (!rootElement) {
	throw new Error("Renderer root element was not found.");
}

createRoot(rootElement).render(
	new URLSearchParams(window.location.search).has("settings") ? (
		<SettingsPanelApp />
	) : (
		<App />
	),
);
