import type { WindowPreferences } from "../renderer/config-file";
import type { Rect } from "./settings-window";
export function fitWindowToWorkArea(
	window: WindowPreferences,
	area: Rect,
): WindowPreferences {
	const width = Math.min(area.width, Math.max(640, window.width));
	const height = Math.min(area.height, Math.max(360, window.height));
	return {
		...window,
		width,
		height,
		x: Math.max(area.x, Math.min(window.x, area.x + area.width - width)),
		y: Math.max(area.y, Math.min(window.y, area.y + area.height - height)),
	};
}
