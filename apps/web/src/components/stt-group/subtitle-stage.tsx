import { Check, Languages } from "lucide-react";
import * as React from "react";
import { useDismissibleLayer } from "#/hooks/use-dismissible-layer";
import { useLocale, useT } from "#/lib/i18n";
import {
	getLanguageLabel,
	isSupportedLanguage,
	type LanguageCode,
	type SttRoomMember,
	type SubtitleLine,
} from "#/lib/stt-group";
import type { SubtitleRenderMode } from "#/lib/stt-group/caption-types";
import { LiveSubtitleList } from "./live-subtitle-list";
export type SubtitleDisplayMode = "both" | "source" | "target";

export type SubtitleStageProps = {
	roomJoined: boolean;
	sttRunning: boolean;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	activeTargetLanguage: LanguageCode;
	subtitleRenderMode: SubtitleRenderMode;
	displayMode: SubtitleDisplayMode;
	lines: SubtitleLine[];
	members: SttRoomMember[];
	onDisplayModeChange: (mode: SubtitleDisplayMode) => void;
	onActiveTargetLanguageChange: (language: LanguageCode) => void;
};

const formatStageLanguageLabel = ({
	language,
	locale,
}: {
	language: LanguageCode;
	locale: string;
}) => {
	if (locale === "zh-CN" && isSupportedLanguage(language)) {
		return (
			new Intl.DisplayNames([locale], { type: "language" }).of(
				language.split("-")[0],
			) ?? getLanguageLabel(language)
		);
	}

	return language;
};

const formatStageLanguagePairLabel = ({
	sourceLanguages,
	targetLanguage,
	locale,
}: {
	sourceLanguages: LanguageCode[];
	targetLanguage: LanguageCode;
	locale: string;
}) => {
	const formattedSources = sourceLanguages.map((language) =>
		formatStageLanguageLabel({ language, locale }),
	);
	const formattedTarget = formatStageLanguageLabel({
		language: targetLanguage,
		locale,
	});

	return `${formattedSources.join(", ")}->${formattedTarget}`;
};

const railBars = Array.from({ length: 28 }, (_, index) => `rail-${index}`);
export function SubtitleStage({
	roomJoined,
	sourceLanguages,
	targetLanguages,
	activeTargetLanguage,
	subtitleRenderMode,
	displayMode,
	lines,
	members,
	onDisplayModeChange,
	onActiveTargetLanguageChange,
}: SubtitleStageProps) {
	const t = useT();
	const { locale } = useLocale();
	const [displayModeMenuOpen, setDisplayModeMenuOpen] = React.useState(false);
	const [targetLanguageMenuOpen, setTargetLanguageMenuOpen] =
		React.useState(false);
	const dropdownRef = useDismissibleLayer({
		open: displayModeMenuOpen,
		onDismiss: () => setDisplayModeMenuOpen(false),
	});
	const targetLanguageDropdownRef = useDismissibleLayer({
		open: targetLanguageMenuOpen,
		onDismiss: () => setTargetLanguageMenuOpen(false),
	});
	const resolvedActiveTargetLanguage = targetLanguages.includes(
		activeTargetLanguage,
	)
		? activeTargetLanguage
		: (targetLanguages[0] ?? "");
	const shortTargetLabels = targetLanguages.map((language) =>
		formatStageLanguageLabel({ language, locale }),
	);
	const targetLanguageLabels = targetLanguages.map((language, index) => ({
		language,
		label:
			shortTargetLabels.filter((label) => label === shortTargetLabels[index])
				.length > 1
				? `${shortTargetLabels[index]} · ${language}`
				: shortTargetLabels[index],
	}));
	const activeTargetLabel =
		targetLanguageLabels.find(
			({ language }) => language === resolvedActiveTargetLanguage,
		)?.label ?? "";
	const activeLanguagePairLabel = formatStageLanguagePairLabel({
		sourceLanguages,
		targetLanguage: resolvedActiveTargetLanguage,
		locale,
	});
	if (!roomJoined) {
		return (
			<div className="empty-stage" id="emptyStage">
				<div className="empty-stage-inner">
					<div className="land-kicker mini">
						<span className="dot-live muted" />
						<span>{t("stage.standby")}</span>
					</div>
					<h2 className="empty-headline">
						{t("stage.emptyHeadlineLine1")}
						<br />
						{t("stage.emptyHeadlineLine2")}
					</h2>
					<p className="empty-body">{t("stage.emptyBody")}</p>
					<div className={"empty-rail"} aria-hidden="true">
						{railBars.map((key, index) => (
							<span
								key={key}
								style={{ "--rail-i": index } as React.CSSProperties}
							/>
						))}
					</div>
				</div>
			</div>
		);
	}

	return (
		<div className="session-stage" id="sessionStage">
			<div className="stage-toolbar">
				<div
					className="stage-chip ghost stage-language-chip"
					title={activeLanguagePairLabel}
				>
					<Languages size={13} />
				</div>
				<fieldset
					className="stage-dropdown-group"
					aria-label={t("stage.controlsLabel")}
				>
					<div
						ref={dropdownRef}
						className="stage-dropdown"
						data-open={displayModeMenuOpen}
					>
						<button
							className="stage-dropdown-trigger stt-arrow-button"
							type="button"
							aria-label={t("stage.sourceDisplay")}
							aria-haspopup="listbox"
							aria-expanded={displayModeMenuOpen}
							onClick={() => setDisplayModeMenuOpen((current) => !current)}
						>
							<span className="stt-arrow-button__label">
								{t("stage.sourceDisplay")}：
								{displayMode === "both"
									? t("stage.modeBoth")
									: displayMode === "source"
										? t("stage.modeSource")
										: t("stage.modeTarget")}
							</span>
							<span className="custom-select-chevron" aria-hidden="true" />
						</button>
						{displayModeMenuOpen ? (
							<div
								className="stage-dropdown-pop"
								role="listbox"
								aria-label={t("stage.sourceDisplayOptions")}
							>
								{(["both", "source", "target"] as const).map((mode) => (
									<button
										key={mode}
										type="button"
										role="option"
										aria-selected={displayMode === mode}
										data-on={displayMode === mode}
										onClick={() => {
											onDisplayModeChange(mode);
											setDisplayModeMenuOpen(false);
										}}
									>
										{mode === "both"
											? t("stage.modeBothOption")
											: mode === "source"
												? t("stage.modeSourceOption")
												: t("stage.modeTargetOption")}
										{displayMode === mode ? (
											<Check size={14} aria-hidden="true" />
										) : null}
									</button>
								))}
							</div>
						) : null}
					</div>
					<div
						ref={targetLanguageDropdownRef}
						className="stage-dropdown"
						data-open={targetLanguageMenuOpen}
					>
						<button
							className="stage-dropdown-trigger stt-arrow-button"
							type="button"
							aria-label={t("stage.targetLanguage")}
							aria-haspopup="listbox"
							aria-expanded={targetLanguageMenuOpen}
							disabled={targetLanguages.length <= 1}
							onClick={() => setTargetLanguageMenuOpen((current) => !current)}
						>
							<span className="stt-arrow-button__label">
								{t("stage.targetLanguage")}：{activeTargetLabel}
							</span>
							<span className="custom-select-chevron" aria-hidden="true" />
						</button>
						{targetLanguageMenuOpen ? (
							<div
								className="stage-dropdown-pop"
								role="listbox"
								aria-label={t("stage.targetLanguage")}
							>
								{targetLanguageLabels.map(({ language, label }) => (
									<button
										key={language}
										role="option"
										type="button"
										data-on={resolvedActiveTargetLanguage === language}
										aria-selected={resolvedActiveTargetLanguage === language}
										onClick={() => {
											onActiveTargetLanguageChange(language);
											setTargetLanguageMenuOpen(false);
										}}
									>
										{label}
										{resolvedActiveTargetLanguage === language ? (
											<Check size={14} aria-hidden="true" />
										) : null}
									</button>
								))}
							</div>
						) : null}
					</div>
				</fieldset>
			</div>
			<LiveSubtitleList
				lines={lines}
				members={members}
				displayMode={displayMode}
				activeTargetLanguage={resolvedActiveTargetLanguage}
				subtitleRenderMode={subtitleRenderMode}
			/>
		</div>
	);
}
