import type { CaptionViewerSettings } from "./caption-store";
import {
	parseViewerSettings,
	serializeViewerSettings,
} from "./viewer-settings";
export type WindowPreferences = {
	x: number;
	y: number;
	width: number;
	height: number;
	alwaysOnTop: boolean;
};
export type ViewerConfig = {
	version: 1;
	window: WindowPreferences;
	settings: CaptionViewerSettings;
};
export const CONFIG_MAX_BYTES = 4 * 1024 * 1024;
const record = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === "object" && !Array.isArray(value);
const number = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);
export function serializeConfig(
	settings: CaptionViewerSettings,
	window: WindowPreferences,
): string {
	return JSON.stringify(
		{
			version: 1,
			window,
			settings: JSON.parse(serializeViewerSettings(settings)),
		},
		null,
		2,
	);
}
export function parseConfig(text: string): ViewerConfig {
	if (new TextEncoder().encode(text).length > CONFIG_MAX_BYTES)
		throw new Error("配置文件不能超过 4 MB");
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		throw new Error("配置不是有效的 JSON 文件");
	}
	if (!record(value) || value.version !== 1)
		throw new Error("仅支持版本为 1 的字幕插件配置");
	const w = value.window;
	const s = value.settings;
	if (
		!record(w) ||
		![w.x, w.y, w.width, w.height].every(number) ||
		typeof w.alwaysOnTop !== "boolean"
	)
		throw new Error("缺少有效的窗口位置、尺寸或置顶配置");
	if (
		!record(s) ||
		typeof s.activeTargetLanguage !== "string" ||
		!["source", "target", "both"].includes(String(s.contentMode)) ||
		!["scroll", "grid"].includes(String(s.layoutMode)) ||
		!record(s.qr)
	)
		throw new Error("缺少有效的布局、显示方式或二维码配置");
	if (
		![1, 2, 3, "scroll"].includes(s.displayRows as number | string) ||
		!["default", "rte2026"].includes(String(s.skin)) ||
		typeof s.sourceColor !== "string" ||
		typeof s.targetColor !== "string" ||
		!/^#[0-9a-f]{6}$/i.test(s.sourceColor) ||
		!/^#[0-9a-f]{6}$/i.test(s.targetColor)
	)
		throw new Error("字幕样式配置缺失或颜色无效");

	for (const field of [
		"sourceFontSize",
		"targetFontSize",
		"opacity",
		"gridRows",
		"gridColumns",
	])
		if (!number(s[field])) throw new Error(`配置字段 ${field} 必须为有限数值`);
	if (
		s.scrollDirection !== undefined &&
		!["up", "down"].includes(String(s.scrollDirection))
	)
		throw new Error("滚动方向必须为 up 或 down");
	if (
		!Array.isArray(s.gridLanguages) ||
		s.gridLanguages.some((v) => typeof v !== "string") ||
		!["unified", "room"].includes(String(s.nicknameMode)) ||
		typeof s.unifiedNickname !== "string"
	)
		throw new Error("语种或昵称配置格式不正确");
	if (
		typeof s.qr.visible !== "boolean" ||
		!["left", "right", "top"].includes(String(s.qr.position)) ||
		![s.qr.width, s.qr.height, s.qr.opacity].every(number) ||
		!Array.isArray(s.qr.titles) ||
		s.qr.titles.length !== 4
	)
		throw new Error("二维码配置不完整");
	for (const title of s.qr.titles)
		if (
			!record(title) ||
			typeof title.text !== "string" ||
			!number(title.fontSize) ||
			typeof title.color !== "string" ||
			!/^#[0-9a-f]{6}$/i.test(title.color) ||
			typeof title.bold !== "boolean" ||
			typeof title.italic !== "boolean"
		)
			throw new Error("二维码标题样式不完整或颜色无效");
	if (
		s.qr.logo !== null &&
		(typeof s.qr.logo !== "string" ||
			s.qr.logo.length > 2 * 1024 * 1024 * 1.4 ||
			!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s.qr.logo))
	)
		throw new Error("活动标志必须为不超过 2 MB 的 PNG、JPEG 或 WebP");
	const bounded = {
		...s,
		sourceFontSize: Math.max(
			12,
			Math.min(48, Math.round(s.sourceFontSize as number)),
		),
		targetFontSize: Math.max(
			12,
			Math.min(48, Math.round(s.targetFontSize as number)),
		),
		opacity:
			Math.round(Math.max(0, Math.min(100, s.opacity as number)) / 10) * 10,
	};
	return {
		version: 1,
		window: {
			x: Math.round(w.x as number),
			y: Math.round(w.y as number),
			width: Math.max(640, Math.round(w.width as number)),
			height: Math.max(360, Math.round(w.height as number)),
			alwaysOnTop: w.alwaysOnTop,
		},
		settings: parseViewerSettings(JSON.stringify(bounded)),
	};
}
