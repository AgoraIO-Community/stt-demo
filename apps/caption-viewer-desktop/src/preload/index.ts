import { contextBridge, ipcRenderer } from "electron";

const subscribe = <T>(channel: string, callback: (payload: T) => void) => {
	const listener = (_event: Electron.IpcRendererEvent, payload: T) => {
		callback(payload);
	};
	ipcRenderer.on(channel, listener);
	return () => {
		ipcRenderer.off(channel, listener);
	};
};

contextBridge.exposeInMainWorld("captionViewer", {
	exportConfig: () => ipcRenderer.invoke("config:export"),
	importConfig: (text: string) => ipcRenderer.invoke("config:import", text),
	openSettings: () => ipcRenderer.invoke("settings:open"),
	closeSettings: () => ipcRenderer.invoke("settings:close"),
	getSettings: () => ipcRenderer.invoke("settings:get"),
	updateSettings: (value: unknown) =>
		ipcRenderer.invoke("settings:update", value),
	onSettingsChange: <T>(callback: (value: T) => void) =>
		subscribe("settings:changed", callback),
	onSettingsOpenChange: (callback: (value: boolean) => void) =>
		subscribe("settings:open-state", callback),
	toggleMaximize: () => ipcRenderer.invoke("window:toggle-maximize"),
	toggleFullscreen: () => ipcRenderer.invoke("window:toggle-fullscreen"),
	onFullscreenChange: (callback: (value: boolean) => void) =>
		subscribe("window:fullscreen-changed", callback),
	setChromeVisible: (visible: boolean) =>
		ipcRenderer.invoke("window:chrome-visible", visible),
	onWindowActivity: (callback: () => void) =>
		subscribe("window:activity", callback),
	minimizeWindow: () => ipcRenderer.invoke("window:minimize"),
	closeWindow: () => ipcRenderer.invoke("window:close"),
	setAlwaysOnTop: (enabled: boolean) =>
		ipcRenderer.invoke("window:set-always-on-top", enabled),
	getAppInfo: () => ipcRenderer.invoke("app:get-info"),
	checkForUpdates: () => ipcRenderer.invoke("app:check-for-updates"),
	copyText: (text: string) => ipcRenderer.invoke("clipboard:write-text", text),
	setChannelName: (channelName: string) =>
		ipcRenderer.invoke("caption-local-server:set-channel", channelName),
	disconnectChannel: () =>
		ipcRenderer.invoke("caption-local-server:disconnect-channel"),
	onLocalServerStatus: <T>(callback: (payload: T) => void) =>
		subscribe("caption-local-server:status", callback),
	onLocalServerMessage: <T>(callback: (payload: T) => void) =>
		subscribe("caption-local-server:message", callback),
});
