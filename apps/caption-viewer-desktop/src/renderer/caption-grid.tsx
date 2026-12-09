import {
	type CSSProperties,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { PluginCaptionUpsertMessage } from "../protocol/plugin-protocol";
import type { CaptionViewerSettings } from "./caption-store";
import { measureCaptionTopClip } from "./caption-top-clip";
import { LiveCaptionText } from "./live-caption-text";
import { clampGridDimension } from "./viewer-settings";

export const SOURCE_LANGUAGE_KEY = "source";
export const getGridLanguages = (sources: string[], targets: string[]) => [
	...(sources.length === 1 ? [`source:${sources[0]}`] : [SOURCE_LANGUAGE_KEY]),
	...targets,
];

export const resolveGridLanguage = (
	selected: string | undefined,
	available: string[],
	index: number,
) => {
	if (
		selected?.startsWith("source:") &&
		available.includes(SOURCE_LANGUAGE_KEY)
	)
		return SOURCE_LANGUAGE_KEY;
	return selected && available.includes(selected)
		? selected
		: (available[index % available.length] ?? SOURCE_LANGUAGE_KEY);
};

export function getGridLanguageRole(language: string) {
	return language === SOURCE_LANGUAGE_KEY ||
		language.startsWith(`${SOURCE_LANGUAGE_KEY}:`)
		? "原文"
		: "译文";
}

export const gridCellCount = (rows: unknown, columns: unknown) =>
	clampGridDimension(rows, 10, 9) * clampGridDimension(columns, 3, 1);

function CaptionCell({
	language,
	lines,
	index,
	allowUnspecifiedSource,
	role,
	mergedSource,
	sentenceMode,
	fontSize,
}: {
	language: string;
	lines: PluginCaptionUpsertMessage[];
	index: number;
	allowUnspecifiedSource: boolean;
	role: "原文" | "译文";
	mergedSource: boolean;
	sentenceMode: boolean;
	fontSize: number;
}) {
	const ref = useRef<HTMLDivElement>(null);
	const clipFrame = useRef<number | null>(null);
	useEffect(
		() => () => {
			if (clipFrame.current !== null) cancelAnimationFrame(clipFrame.current);
			clipFrame.current = null;
		},
		[],
	);
	const [compact, setCompact] = useState(false);
	const source =
		language === SOURCE_LANGUAGE_KEY || language.startsWith("source:");
	const sourceCode = language.split(":")[1];
	const followRender = useCallback(() => {
		const el = ref.current;
		if (el) {
			el.scrollTop = el.scrollHeight;
			if (clipFrame.current === null) {
				clipFrame.current = requestAnimationFrame(() => {
					clipFrame.current = null;
					el.style.clipPath = `inset(${measureCaptionTopClip(el)}px 0 0)`;
				});
			}
		}
	}, []);
	const languageCode =
		source && mergedSource
			? "Speaker"
			: (source ? (sourceCode ?? "zh-CN") : language)
					.split("-")[0]
					.toUpperCase();
	const texts = lines
		.map((line) => ({
			id: line.lineId,
			pending:
				line.lineId === lines.at(-1)?.lineId &&
				!(source
					? (line.sourceFinal ?? line.isFinal)
					: (line.translationFinals?.[language] ?? line.isFinal)),
			language: source ? (sourceCode ?? line.sourceLanguage) : language,
			text: source
				? !sourceCode ||
					sourceCode === "auto" ||
					(allowUnspecifiedSource && !line.sourceLanguage) ||
					line.sourceLanguage === sourceCode
					? line.sourceText
					: undefined
				: line.translations[language],
		}))
		.filter((line) => line.text);
	const known = useRef(new Set(texts.map((line) => line.id)));
	useEffect(() => {
		known.current = new Set(texts.map((line) => line.id));
	}, [texts]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: Follow text changes within the same fixed cell.
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const follow = () => {
			// Stream updates must reach the final line before paint; smooth scrolling
			// otherwise perpetually trails fast updates and exposes clipped glyphs.
			followRender();
			setCompact(
				(element.parentElement?.clientHeight ?? element.clientHeight) < 42,
			);
		};
		follow();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(follow);
		observer.observe(element);
		return () => observer.disconnect();
	}, [lines, language, sentenceMode, fontSize, followRender]);
	return (
		<section
			className="caption-cell"
			data-line-mode={sentenceMode ? "sentence" : "continuous"}
			data-compact={compact}
			aria-label={`第 ${index + 1} 格 ${languageCode} ${role}`}
		>
			<span className="caption-cell-labels">
				<span className="caption-cell-language">{languageCode}</span>
			</span>
			<div className="caption-cell-content">
				<div className="caption-cell-viewport" ref={ref}>
					<div className="caption-cell-stack">
						{texts.length ? (
							<p
								dir={
									/^(ar|he|fa|ur)(-|$)/i.test(
										source
											? (sourceCode ?? texts[0]?.language ?? "")
											: language,
									)
										? "rtl"
										: "ltr"
								}
							>
								{texts.map((line, textIndex) => (
									<span
										key={line.id}
										className={
											sentenceMode
												? `caption-cell-sentence${line.pending ? " is-outputting" : ""}`
												: undefined
										}
										dir={
											line.language
												? /^(ar|he|fa|ur)(-|$)/i.test(line.language)
													? "rtl"
													: "ltr"
												: "auto"
										}
									>
										{!sentenceMode &&
										textIndex > 0 &&
										!/^(zh|ja|ko)(-|$)/i.test(line.language ?? "")
											? " "
											: null}
										<LiveCaptionText
											text={line.text ?? ""}
											language={line.language ?? "source"}
											pending={sentenceMode && line.pending}
											animate
											animateOnMount={!known.current.has(line.id)}
											onRender={followRender}
										/>
									</span>
								))}
								{!source &&
								lines.length > 0 &&
								!lines.at(-1)?.translations[language] ? (
									<output
										className="caption-caret is-waiting"
										aria-label="等待译文"
									/>
								) : null}
							</p>
						) : (
							<p className="cell-waiting">
								<output
									className="caption-caret is-waiting"
									aria-label="等待字幕"
								/>
							</p>
						)}
					</div>
				</div>
			</div>
		</section>
	);
}

export function CaptionGrid({
	lines,
	settings,
	languages,
	sourceLanguages = [],
}: {
	lines: PluginCaptionUpsertMessage[];
	settings: CaptionViewerSettings;
	languages: string[];
	sourceLanguages?: string[];
}) {
	const rows = clampGridDimension(settings.gridRows, 10, 9);
	const columns = clampGridDimension(settings.gridColumns, 3, 1);
	const gridRef = useRef<HTMLElement>(null);
	const [narrow, setNarrow] = useState(false);
	useLayoutEffect(() => {
		const grid = gridRef.current;
		if (!grid || typeof ResizeObserver === "undefined") return;
		const measure = () => setNarrow(grid.clientWidth / columns < 180);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(grid);
		return () => observer.disconnect();
	}, [columns]);
	const available = getGridLanguages(sourceLanguages, languages);
	const textHeight =
		typeof settings.maxCaptionRows === "number"
			? settings.targetFontSize * 1.35 * settings.maxCaptionRows
			: null;
	return (
		<section
			ref={gridRef}
			className="caption-grid"
			data-narrow={narrow}
			aria-label="宫格字幕"
			style={
				{
					gridTemplateRows: `repeat(${rows}, minmax(${textHeight === null ? "0" : `${textHeight + (narrow ? 32 : 8)}px`}, 1fr))`,
					gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
					"--caption-grid-text-height":
						textHeight !== null ? `${textHeight}px` : "100%",
					"--grid-font-size": `${settings.targetFontSize}px`,
				} as CSSProperties
			}
		>
			{Array.from({ length: rows * columns }, (_, index) => {
				const selected = settings.gridLanguages?.[index];
				const language = resolveGridLanguage(selected, available, index);
				return (
					<CaptionCell
						// biome-ignore lint/suspicious/noArrayIndexKey: Cell slots retain identity when language or content changes.
						key={`cell-${index + 1}`}
						index={index}
						sentenceMode={settings.gridLineMode === "sentence"}
						fontSize={settings.targetFontSize}
						allowUnspecifiedSource={sourceLanguages.length <= 1}
						language={language}
						mergedSource={sourceLanguages.length > 1}
						role={getGridLanguageRole(language)}
						lines={lines}
					/>
				);
			})}
		</section>
	);
}
