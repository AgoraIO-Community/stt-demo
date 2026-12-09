import path from "node:path";
import { BrowserWindow, screen } from "electron";

export type Rect = { x: number; y: number; width: number; height: number };
export const SETTINGS_PANEL_WIDTH = 316;
export function placeSettingsPanel(
	main: Rect,
	area: Rect,
	fullscreen = false,
): Rect {
	return {
		x: main.x + main.width - (fullscreen ? SETTINGS_PANEL_WIDTH : 0),
		// Follow the main window vertically, including partial offscreen placement.
		y: main.y,
		width: SETTINGS_PANEL_WIDTH,
		height: Math.min(main.height, area.height),
	};
}

export function createSettingsWindow(
	main: BrowserWindow,
	url: string,
	onClosed: () => void,
	platform: NodeJS.Platform = process.platform,
) {
	let restoreBounds: Rect | null = null;
	let reservedWidth: number | null = null;
	let positioning = false;
	const nativeChild = platform === "darwin";
	let settleTimer: ReturnType<typeof setTimeout> | undefined;
	const reserveSpace = () => {
		const current = main.getBounds();
		const area = screen.getDisplayMatching(current).workArea;
		// Native fullscreen owns the main bounds. Keep settings inside its Space.
		if (main.isFullScreen()) return placeSettingsPanel(current, area, true);
		const width = Math.min(
			current.width,
			Math.max(640, area.width - SETTINGS_PANEL_WIDTH),
		);
		if (width < current.width && !restoreBounds) {
			restoreBounds = current;
			reservedWidth = width;
		}
		const next = {
			...current,
			width,
			x: Math.min(
				Math.max(area.x, current.x),
				area.x + area.width - width - SETTINGS_PANEL_WIDTH,
			),
			// Following the panel must not undo a user's partial offscreen placement.
			y: current.y,
		};
		if (
			next.x !== current.x ||
			next.y !== current.y ||
			next.width !== current.width
		)
			main.setBounds(next);
		return placeSettingsPanel(main.getBounds(), area);
	};
	const bounds = reserveSpace();
	const panel = new BrowserWindow({
		...bounds,
		parent: nativeChild ? main : undefined,
		frame: false,
		fullscreenable: false,
		resizable: false,
		show: false,
		alwaysOnTop: main.isAlwaysOnTop(),
		backgroundColor: "#101722",
		webPreferences: {
			preload: path.join(import.meta.dirname, "../preload/index.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
		},
	});
	panel.removeMenu();
	const follow = () => {
		if (panel.isDestroyed() || main.isDestroyed()) return;
		if (positioning) return;
		positioning = true;
		try {
			const currentMain = main.getBounds();
			const next = placeSettingsPanel(
				currentMain,
				screen.getDisplayMatching(currentMain).workArea,
				main.isFullScreen(),
			);
			const current = panel.getBounds();
			if (
				next.x !== current.x ||
				next.y !== current.y ||
				next.width !== current.width ||
				next.height !== current.height
			)
				panel.setBounds(next);
		} finally {
			positioning = false;
		}
	};
	let panelPinned = main.isAlwaysOnTop();
	const syncLevel = () => {
		if (panel.isDestroyed() || main.isDestroyed()) return;
		const pinned = main.isAlwaysOnTop();
		if (pinned === panelPinned) return;
		panelPinned = pinned;
		panel.setAlwaysOnTop(pinned);
	};
	const resize = () => {
		if (positioning || main.isDestroyed() || panel.isDestroyed()) return;
		positioning = true;
		try {
			reserveSpace();
		} finally {
			positioning = false;
		}
		follow();
	};
	const move = nativeChild
		? () => {
				// AppKit moves the child in the same native transaction as its parent.
				// Only correct OS edge constraints after the move notifications settle.
				clearTimeout(settleTimer);
				settleTimer = setTimeout(follow, 150);
			}
		: follow;
	const hide = () => {
		clearTimeout(settleTimer);
		panel.hide();
	};
	const show = () => {
		if (!panel.isDestroyed()) {
			panel.show();
			// AppKit constrains a newly shown window; restore the shared position after show.
			follow();
		}
	};
	main.on("move", move);
	main.on("resize", resize);
	main.on("enter-full-screen", resize);
	main.on("leave-full-screen", resize);
	main.on("always-on-top-changed", syncLevel);
	main.on("minimize", hide);
	main.on("restore", show);
	const close = () => {
		if (!panel.isDestroyed()) panel.destroy();
	};
	main.on("closed", close);
	panel.on("closed", () => {
		clearTimeout(settleTimer);
		main.off("move", move);
		main.off("resize", resize);
		main.off("enter-full-screen", resize);
		main.off("leave-full-screen", resize);
		main.off("always-on-top-changed", syncLevel);
		main.off("minimize", hide);
		main.off("restore", show);
		main.off("closed", close);
		if (
			restoreBounds &&
			!main.isDestroyed() &&
			!main.isFullScreen() &&
			main.getBounds().width === reservedWidth
		) {
			const area = screen.getDisplayMatching(main.getBounds()).workArea;
			const width = Math.min(restoreBounds.width, area.width);
			const height = Math.min(restoreBounds.height, area.height);
			main.setBounds({
				width,
				height,
				x: Math.max(
					area.x,
					Math.min(restoreBounds.x, area.x + area.width - width),
				),
				y: Math.max(
					area.y,
					Math.min(restoreBounds.y, area.y + area.height - height),
				),
			});
		}
		onClosed();
	});
	panel.once("ready-to-show", show);
	void panel.loadURL(`${url}${url.includes("?") ? "&" : "?"}settings=1`);
	return panel;
}
