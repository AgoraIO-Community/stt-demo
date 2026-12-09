import path from "node:path";
import { BrowserWindow } from "electron";

type CreateCaptionWindowOptions = {
	platform?: NodeJS.Platform;
	shouldCloseImmediately?: () => boolean;
};

export const createCaptionWindow = ({
	platform = process.platform,
	shouldCloseImmediately = () => false,
}: CreateCaptionWindowOptions = {}) => {
	const window = new BrowserWindow({
		width: 1120,
		height: 630,
		minWidth: 640,
		minHeight: 360,
		frame: false,
		titleBarStyle: platform === "darwin" ? "hiddenInset" : "default",
		alwaysOnTop: false,
		transparent: true,
		show: false,
		backgroundColor: "#00000000",
		webPreferences: {
			preload: path.join(import.meta.dirname, "../preload/index.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	if (platform === "win32") {
		window.removeMenu();
	}
	let isClosing = false;
	let hasShown = false;

	const showWhenRendererIsReady = () => {
		if (!hasShown && !isClosing && !window.isDestroyed()) {
			hasShown = true;
			window.show();
		}
	};

	window.once("ready-to-show", showWhenRendererIsReady);
	window.webContents.once("did-finish-load", showWhenRendererIsReady);

	window.on("close", (event) => {
		if (isClosing || shouldCloseImmediately()) {
			return;
		}

		event.preventDefault();
		isClosing = true;
		window.hide();
		setImmediate(() => {
			if (!window.isDestroyed()) {
				window.destroy();
			}
		});
	});

	return window;
};
