import { useServerFn } from "@tanstack/react-start";
import { ChevronRight } from "lucide-react";
import * as React from "react";
import { updateLocale, useLocale, useT } from "#/lib/i18n";
import type { SttRoomMember, SubtitleLine } from "#/lib/stt-group";
import type { SubtitleRenderMode } from "#/lib/stt-group/caption-types";
import {
	nativeLanguageName,
	trackViewerAction,
	VIEWER_RESOURCES,
} from "#/lib/stt-group/viewer-resources";
import { LiveSubtitleList } from "./live-subtitle-list";
import { MobileSheet } from "./mobile-sheet";
export type MobileViewerState =
	| "connecting"
	| "live"
	| "reconnecting"
	| "expired"
	| "ended"
	| "error";
export type MobileViewerProps = {
	state: MobileViewerState;
	errorMessage?: string;
	channelName: string;
	brandName?: string;
	brandLogoUrl?: string | null;
	sourceLanguages: string[];
	targetLanguages: string[];
	subtitleRenderMode: SubtitleRenderMode;
	lines: SubtitleLine[];
	members: SttRoomMember[];
	displayMode: "both" | "source" | "target";
	onDisplayModeChange: (mode: "both" | "source" | "target") => void;
	activeTargetLanguage: string;
	onActiveTargetLanguageChange: (language: string) => void;
};
export function MobileViewer({
	state,
	errorMessage,
	channelName,
	targetLanguages,
	subtitleRenderMode,
	lines,
	members,
	displayMode,
	onDisplayModeChange,
	activeTargetLanguage,
	onActiveTargetLanguageChange,
}: MobileViewerProps) {
	const t = useT();
	const { locale, setLocale } = useLocale();
	const updateLocaleFn = useServerFn(updateLocale);
	const [sheet, setSheet] = React.useState<
		"display" | "language" | "more" | "resources" | null
	>(null);
	const [promotion, setPromotion] = React.useState(true);
	const [localeError, setLocaleError] = React.useState("");
	const changeLocale = async (next: "zh-CN" | "en-US") => {
		try {
			await updateLocaleFn({ data: { locale: next } });
			setLocale(next);
			document.documentElement.lang = next;
			setLocaleError("");
		} catch {
			setLocaleError(t("mobile.localeFailed"));
		}
	};
	const modeLabel = (mode: "both" | "source" | "target") =>
		t(
			mode === "both"
				? "mobile.displayModeBoth"
				: mode === "source"
					? "mobile.displayModeSource"
					: "mobile.displayModeTarget",
		);
	const active = targetLanguages.includes(activeTargetLanguage)
		? activeTargetLanguage
		: (targetLanguages[0] ?? "");
	const terminal = state !== "live" && state !== "reconnecting";
	const openResources = () => {
		trackViewerAction("promotion_open");
		setSheet("resources");
	};
	return (
		<main className="mobile-viewer-page">
			<header className="mobile-topbar">
				<img className="irte-wordmark" src="/irte-logo.svg" alt="iRTE 2026" />
				<div>
					<button
						type="button"
						aria-label={t("mobile.switchLocale")}
						onClick={() =>
							void changeLocale(locale === "zh-CN" ? "en-US" : "zh-CN")
						}
					>
						{locale === "zh-CN" ? "EN" : "中"}
					</button>
					<button
						type="button"
						aria-label={t("mobile.more")}
						onClick={() => setSheet("more")}
					>
						···
					</button>
				</div>
			</header>
			{localeError ? <p role="alert">{localeError}</p> : null}
			{terminal ? (
				<section className="mobile-viewer-status" aria-live="polite">
					<h1>
						{state === "connecting"
							? t("mobile.connecting")
							: state === "expired"
								? t("mobile.expired")
								: state === "ended"
									? t("mobile.ended")
									: (errorMessage ?? t("errors.mobileViewerConnectFailed"))}
					</h1>
					<p>
						{state === "connecting"
							? t("mobile.loadingHint")
							: channelName && state !== "expired"
								? t("mobile.autoReconnectHint")
								: t("mobile.scanAgain")}
					</p>
				</section>
			) : (
				<>
					{state === "reconnecting" ? (
						<output className="mobile-reconnecting">
							{t("mobile.reconnecting")}
						</output>
					) : null}
					<LiveSubtitleList
						lines={lines}
						members={members}
						displayMode={
							displayMode === "target" && !targetLanguages.length
								? "source"
								: displayMode
						}
						activeTargetLanguage={active}
						subtitleRenderMode={subtitleRenderMode}
					/>
					<footer className="mobile-bottom">
						{promotion ? (
							<div className="mobile-promotion">
								<button type="button" onClick={openResources}>
									{t("mobile.promotionBrand")}{" "}
									<span>{t("mobile.explore")} ↗</span>
								</button>
								<button
									type="button"
									aria-label={t("mobile.hidePromotion")}
									onClick={() => {
										setPromotion(false);
										trackViewerAction("promotion_close");
									}}
								>
									×
								</button>
							</div>
						) : (
							<button
								className="mobile-promotion-restore"
								type="button"
								aria-label={t("mobile.restorePromotion")}
								onClick={() => {
									setPromotion(true);
									trackViewerAction("promotion_restore");
								}}
							>
								↗
							</button>
						)}
						<nav
							className="mobile-controls"
							aria-label={t("mobile.displayModeLabel")}
						>
							<button type="button" onClick={() => setSheet("display")}>
								{t("mobile.show")} <strong>{modeLabel(displayMode)}</strong>
							</button>
							<button
								type="button"
								disabled={!targetLanguages.length}
								title={
									!targetLanguages.length
										? t("mobile.noTranslation")
										: undefined
								}
								onClick={() => setSheet("language")}
							>
								{t("mobile.translateTo")}{" "}
								<strong>
									{active
										? nativeLanguageName(active)
										: t("mobile.noTranslation")}
								</strong>
							</button>
						</nav>
					</footer>
				</>
			)}
			{sheet ? (
				<MobileSheet
					title={t(`mobile.sheet${sheet[0]?.toUpperCase()}${sheet.slice(1)}`)}
					onClose={() => setSheet(null)}
				>
					{sheet === "display" ? (
						<div className="mobile-sheet-options">
							{(["both", "source", "target"] as const).map((mode) => (
								<button
									type="button"
									key={mode}
									aria-pressed={displayMode === mode}
									disabled={mode === "target" && !targetLanguages.length}
									onClick={() => {
										onDisplayModeChange(mode);
										setSheet(null);
									}}
								>
									{modeLabel(mode)} {displayMode === mode ? "✓" : ""}
								</button>
							))}
							{!targetLanguages.length ? (
								<p>{t("mobile.noTranslation")}</p>
							) : null}
						</div>
					) : null}
					{sheet === "language" ? (
						<div className="mobile-sheet-options">
							{targetLanguages.map((language) => (
								<button
									type="button"
									key={language}
									aria-pressed={active === language}
									onClick={() => {
										onActiveTargetLanguageChange(language);
										setSheet(null);
									}}
								>
									{nativeLanguageName(language)}{" "}
									{active === language ? "✓" : ""}
								</button>
							))}
						</div>
					) : null}
					{sheet === "more" ? (
						<div className="mobile-more-list">
							<button
								className="mobile-more-row"
								type="button"
								aria-label={`${t("mobile.interfaceLanguage")} ${locale === "zh-CN" ? "中文" : "English"}`}
								onClick={() =>
									void changeLocale(locale === "zh-CN" ? "en-US" : "zh-CN")
								}
							>
								<span>{t("mobile.interfaceLanguage")}</span>
								<span className="mobile-more-row-value">
									{locale === "zh-CN" ? "中文" : "English"}
									<ChevronRight size={18} aria-hidden="true" />
								</span>
							</button>
							<div className="mobile-more-row">
								<span>{t("mobile.roomNumber")}</span>
								<bdi className="mobile-more-row-value">
									{channelName || "—"}
								</bdi>
							</div>
						</div>
					) : null}
					{sheet === "resources" ? (
						<div className="mobile-sheet-options">
							{VIEWER_RESOURCES.map((resource) => (
								<a
									key={resource.id}
									href={resource.url}
									target="_blank"
									rel="noopener noreferrer"
									onClick={() =>
										trackViewerAction("resource_click", resource.id)
									}
								>
									{t(
										`mobile.resource${resource.id[0]?.toUpperCase()}${resource.id.slice(1)}`,
									)}{" "}
									↗
								</a>
							))}
						</div>
					) : null}
				</MobileSheet>
			) : null}
		</main>
	);
}
