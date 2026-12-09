import type {
	PluginCaptionUpsertMessage,
	PluginContentMode,
	PluginDisplayRows,
} from "../protocol/plugin-protocol";

export const MAX_CAPTION_LINES = 1000;
export const AUTO_FOLLOW_BOTTOM_THRESHOLD_PX = 50;

export type CaptionViewerSettings = {
	qr?: import("./qr-settings").QrSettings;
	activeTargetLanguage: string;
	layoutMode?: "scroll" | "grid";
	gridRows?: number;
	gridLineMode?: "continuous" | "sentence";
	maxCaptionRows?: number | "auto";
	gridColumns?: number;
	gridLanguages?: string[];
	scrollDirection?: "up" | "down";
	nicknameMode?: "unified" | "room";
	unifiedNickname?: string;
	contentMode: PluginContentMode;
	displayRows: PluginDisplayRows;
	sourceFontSize: number;
	targetFontSize: number;
	sourceColor: string;
	targetColor: string;
	opacity: 100 | 90 | 80 | 70 | 60 | 50 | 40 | 30 | 20 | 10 | 0;
	skin: "default" | "rte2026";
};

export type CaptionViewportState = {
	autoFollow: boolean;
	newCaptionCount: number;
};

export type CaptionScrollMetrics = {
	scrollTop: number;
	clientHeight: number;
	scrollHeight: number;
};

export const resetCaptionViewport = (): CaptionViewportState => ({
	autoFollow: true,
	newCaptionCount: 0,
});

export type ProjectedCaptionLine = Omit<
	PluginCaptionUpsertMessage,
	"sourceText"
> & {
	sourceText?: string;
	targetText?: string;
};

const nextViewportAfterCaption = (
	viewport: CaptionViewportState,
): CaptionViewportState =>
	viewport.autoFollow
		? { ...viewport, newCaptionCount: 0 }
		: { ...viewport, newCaptionCount: viewport.newCaptionCount + 1 };

export function upsertCaptionLine(
	lines: PluginCaptionUpsertMessage[],
	next: PluginCaptionUpsertMessage,
): PluginCaptionUpsertMessage[];
export function upsertCaptionLine(
	lines: PluginCaptionUpsertMessage[],
	next: PluginCaptionUpsertMessage,
	viewport: CaptionViewportState,
): [PluginCaptionUpsertMessage[], CaptionViewportState];
export function upsertCaptionLine(
	lines: PluginCaptionUpsertMessage[],
	next: PluginCaptionUpsertMessage,
	viewport?: CaptionViewportState,
) {
	const index = lines.findIndex((line) => line.lineId === next.lineId);
	const merged =
		index < 0
			? [...lines, next].sort(
					(left, right) => left.timestampMs - right.timestampMs,
				)
			: lines.map((line, i) =>
					i === index ? { ...next, timestampMs: line.timestampMs } : line,
				);
	const nextLines = merged.slice(-MAX_CAPTION_LINES);

	if (!viewport) {
		return nextLines;
	}

	return [nextLines, nextViewportAfterCaption(viewport)];
}

export const removeCaptionLine = (
	lines: PluginCaptionUpsertMessage[],
	lineId: string,
) => lines.filter((line) => line.lineId !== lineId);

// Display-only fallback: keep raw messages intact so late translations win.
export const fillSameLanguageTranslations = (
	lines: PluginCaptionUpsertMessage[],
	sourceLanguages: string[],
	targetLanguages: string[],
): PluginCaptionUpsertMessage[] => {
	if (sourceLanguages.length <= 1) return lines;
	return lines.map((line) => {
		const language = line.sourceLanguage;
		if (
			!language ||
			!line.sourceText ||
			!sourceLanguages.includes(language) ||
			!targetLanguages.includes(language) ||
			line.translations[language]
		)
			return line;
		return {
			...line,
			translations: { ...line.translations, [language]: line.sourceText },
			translationFinals: {
				...line.translationFinals,
				[language]: line.sourceFinal ?? line.isFinal,
			},
		};
	});
};

export const projectVisibleLines = (
	lines: PluginCaptionUpsertMessage[],
	settings: CaptionViewerSettings,
): ProjectedCaptionLine[] => {
	const currentLineId = lines.at(-1)?.lineId;
	const displayableLines =
		settings.contentMode === "target"
			? lines.filter(
					(line) =>
						line.lineId === currentLineId ||
						Boolean(line.translations[settings.activeTargetLanguage]),
				)
			: lines;
	const visible =
		settings.displayRows === "scroll"
			? displayableLines
			: displayableLines.slice(-settings.displayRows);

	return visible.map((line) => {
		const { sourceText, ...rest } = line;
		const targetText = line.translations[settings.activeTargetLanguage];
		const shouldProjectTarget =
			settings.contentMode !== "source" &&
			(Boolean(targetText) || line.lineId === currentLineId);
		return {
			...rest,
			...(settings.contentMode !== "target" && sourceText !== undefined
				? { sourceText }
				: {}),
			...(shouldProjectTarget ? { targetText: targetText ?? "" } : {}),
		};
	});
};

export const isNearCaptionBottom = (
	metrics: CaptionScrollMetrics,
	thresholdPx = AUTO_FOLLOW_BOTTOM_THRESHOLD_PX,
) =>
	metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight <=
	thresholdPx;

export const handleCaptionScroll = (
	viewport: CaptionViewportState,
	metrics: CaptionScrollMetrics,
): CaptionViewportState =>
	isNearCaptionBottom(metrics)
		? { autoFollow: true, newCaptionCount: 0 }
		: { ...viewport, autoFollow: false };

export const jumpToLatestCaptions = (
	_viewport: CaptionViewportState,
): CaptionViewportState => resetCaptionViewport();
