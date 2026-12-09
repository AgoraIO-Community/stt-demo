import type { CaptionViewerSettings } from "./caption-store";
import { DEFAULT_QR_SETTINGS, parseQrSettings } from "./qr-settings";

export const CAPTION_VIEWER_SETTINGS_STORAGE_KEY =
	"stt-caption-viewer-settings-v1";

export const MIN_CAPTION_FONT_SIZE = 1;
export const MAX_CAPTION_FONT_SIZE = Number.MAX_SAFE_INTEGER;

export const DEFAULT_CAPTION_VIEWER_SETTINGS: CaptionViewerSettings = {
	qr: DEFAULT_QR_SETTINGS,
	activeTargetLanguage: "en-US",
	contentMode: "both",
	layoutMode: "scroll",
	gridRows: 9,
	gridLineMode: "continuous",
	maxCaptionRows: "auto",
	gridColumns: 1,
	gridLanguages: [],
	scrollDirection: "up",
	nicknameMode: "unified",
	unifiedNickname: "声网",
	displayRows: "scroll",
	sourceFontSize: 14,
	targetFontSize: 14,
	sourceColor: "#c3c3c3",
	targetColor: "#ffffff",
	opacity: 100,
	skin: "default",
};

export const CAPTION_OPACITY_OPTIONS = [
	{ value: 100, label: "不透明" },
	{ value: 90, label: "90%" },
	{ value: 80, label: "80%" },
	{ value: 70, label: "70%" },
	{ value: 60, label: "60%" },
	{ value: 50, label: "50%" },
	{ value: 40, label: "40%" },
	{ value: 30, label: "30%" },
	{ value: 20, label: "20%" },
	{ value: 10, label: "10%" },
	{ value: 0, label: "全透明" },
] as const;

const CONTENT_MODES = ["source", "target", "both"] as const;
const DISPLAY_ROWS = [1, 2, 3, "scroll"] as const;
const LEGACY_FONT_SIZES = {
	small: 18,
	medium: 24,
	large: 30,
} as const;
const OPACITIES = CAPTION_OPACITY_OPTIONS.map((option) => option.value);
const SKINS = ["default", "rte2026"] as const;
const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

const includes = <T>(values: readonly T[], value: unknown): value is T =>
	values.includes(value as T);

const isCaptionFontSize = (value: unknown): value is number =>
	typeof value === "number" &&
	Number.isInteger(value) &&
	value >= MIN_CAPTION_FONT_SIZE &&
	value <= MAX_CAPTION_FONT_SIZE;

const normalizeColor = (value: unknown, fallback: string) =>
	typeof value === "string" && HEX_COLOR_PATTERN.test(value)
		? value.toLowerCase()
		: fallback;

const resolveLegacyTargetFontSize = (value: unknown) =>
	typeof value === "string" && value in LEGACY_FONT_SIZES
		? LEGACY_FONT_SIZES[value as keyof typeof LEGACY_FONT_SIZES]
		: DEFAULT_CAPTION_VIEWER_SETTINGS.targetFontSize;

export const parseViewerSettings = (
	serialized: string | null,
): CaptionViewerSettings => {
	if (!serialized) {
		return DEFAULT_CAPTION_VIEWER_SETTINGS;
	}

	try {
		const value: unknown = JSON.parse(serialized);
		if (typeof value !== "object" || value === null) {
			return DEFAULT_CAPTION_VIEWER_SETTINGS;
		}

		const settings = value as Record<string, unknown>;

		return {
			qr: parseQrSettings(settings.qr),
			layoutMode: settings.layoutMode === "grid" ? "grid" : "scroll",
			gridRows: clampGridDimension(settings.gridRows, 10, 9),
			gridLineMode:
				settings.gridLineMode === "sentence" ? "sentence" : "continuous",
			maxCaptionRows:
				typeof settings.maxCaptionRows === "number" &&
				Number.isInteger(settings.maxCaptionRows) &&
				settings.maxCaptionRows >= 1 &&
				settings.maxCaptionRows <= 10
					? settings.maxCaptionRows
					: "auto",
			gridColumns: clampGridDimension(settings.gridColumns, 3, 1),
			gridLanguages: Array.isArray(settings.gridLanguages)
				? settings.gridLanguages
						.filter((v): v is string => typeof v === "string")
						.slice(0, 30)
				: [],
			scrollDirection: settings.scrollDirection === "down" ? "down" : "up",
			nicknameMode: settings.nicknameMode === "room" ? "room" : "unified",
			unifiedNickname:
				typeof settings.unifiedNickname === "string"
					? Array.from(settings.unifiedNickname.trim()).slice(0, 50).join("") ||
						"声网"
					: "声网",
			activeTargetLanguage:
				typeof settings.activeTargetLanguage === "string"
					? settings.activeTargetLanguage
					: DEFAULT_CAPTION_VIEWER_SETTINGS.activeTargetLanguage,
			contentMode: includes(CONTENT_MODES, settings.contentMode)
				? settings.contentMode
				: DEFAULT_CAPTION_VIEWER_SETTINGS.contentMode,
			displayRows: includes(DISPLAY_ROWS, settings.displayRows)
				? settings.displayRows
				: DEFAULT_CAPTION_VIEWER_SETTINGS.displayRows,
			sourceFontSize: isCaptionFontSize(settings.sourceFontSize)
				? settings.sourceFontSize
				: DEFAULT_CAPTION_VIEWER_SETTINGS.sourceFontSize,
			targetFontSize: isCaptionFontSize(settings.targetFontSize)
				? settings.targetFontSize
				: resolveLegacyTargetFontSize(settings.fontSize),
			sourceColor: normalizeColor(
				settings.sourceColor,
				DEFAULT_CAPTION_VIEWER_SETTINGS.sourceColor,
			),
			targetColor: normalizeColor(
				settings.targetColor,
				DEFAULT_CAPTION_VIEWER_SETTINGS.targetColor,
			),
			opacity: includes(OPACITIES, settings.opacity)
				? settings.opacity
				: DEFAULT_CAPTION_VIEWER_SETTINGS.opacity,
			skin: includes(SKINS, settings.skin)
				? settings.skin
				: DEFAULT_CAPTION_VIEWER_SETTINGS.skin,
		};
	} catch {
		return DEFAULT_CAPTION_VIEWER_SETTINGS;
	}
};

export const resolveActiveTargetLanguage = (
	targetLanguages: string[],
	persistedLanguage: string,
	sessionActiveLanguage?: string,
) => {
	if (targetLanguages.length === 0) {
		return persistedLanguage || sessionActiveLanguage || "en-US";
	}

	return (
		[persistedLanguage, sessionActiveLanguage, targetLanguages[0]].find(
			(language): language is string =>
				typeof language === "string" && targetLanguages.includes(language),
		) ?? "en-US"
	);
};

export const resolveViewerSettings = ({
	persisted,
	targetLanguages,
	sessionActiveLanguage,
}: {
	persisted: CaptionViewerSettings;
	targetLanguages: string[];
	sessionActiveLanguage?: string;
}): CaptionViewerSettings => ({
	...persisted,
	activeTargetLanguage: resolveActiveTargetLanguage(
		targetLanguages,
		persisted.activeTargetLanguage,
		sessionActiveLanguage,
	),
});

export const serializeViewerSettings = (settings: CaptionViewerSettings) =>
	JSON.stringify({
		qr: parseQrSettings(settings.qr),
		layoutMode: settings.layoutMode ?? "scroll",
		gridRows: settings.gridRows ?? 9,
		gridLineMode: settings.gridLineMode ?? "continuous",
		maxCaptionRows: settings.maxCaptionRows ?? "auto",
		gridColumns: settings.gridColumns ?? 1,
		gridLanguages: settings.gridLanguages ?? [],
		scrollDirection: settings.scrollDirection ?? "up",
		nicknameMode: settings.nicknameMode ?? "unified",
		unifiedNickname: settings.unifiedNickname ?? "声网",
		activeTargetLanguage: settings.activeTargetLanguage,
		contentMode: settings.contentMode,
		displayRows: settings.displayRows,
		sourceFontSize: settings.sourceFontSize,
		targetFontSize: settings.targetFontSize,
		sourceColor: settings.sourceColor,
		targetColor: settings.targetColor,
		opacity: settings.opacity,
		skin: settings.skin,
	});

export function clampGridDimension(
	value: unknown,
	maximum: number,
	fallback: number,
): number {
	const number =
		typeof value === "number" || (typeof value === "string" && value.trim())
			? Number(value)
			: NaN;
	return Number.isFinite(number)
		? Math.max(1, Math.min(maximum, Math.round(number)))
		: fallback;
}
