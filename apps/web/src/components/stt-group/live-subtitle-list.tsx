import * as React from "react";
import { useT } from "#/lib/i18n";
import {
	projectSubtitleDisplayLines,
	type SttRoomMember,
	type SubtitleLine,
} from "#/lib/stt-group";
import type { SubtitleRenderMode } from "#/lib/stt-group/caption-types";
import { languageDirection } from "#/lib/stt-group/viewer-resources";
import { LiveTranslation } from "./live-translation";
import { useSubtitleAutoFollow } from "./use-subtitle-auto-follow";

export function LiveSubtitleList({
	lines: rawLines,
	members,
	displayMode,
	activeTargetLanguage,
	subtitleRenderMode = "append",
}: {
	lines: SubtitleLine[];
	members: SttRoomMember[];
	displayMode: "both" | "source" | "target";
	activeTargetLanguage: string;
	subtitleRenderMode?: SubtitleRenderMode;
}) {
	const t = useT();
	const lines = React.useMemo(
		() => projectSubtitleDisplayLines(rawLines, subtitleRenderMode),
		[rawLines, subtitleRenderMode],
	);
	const previousContent = React.useRef(new Map<string, string>());
	const unreadIds = React.useRef(new Set<string>());
	const [unread, setUnread] = React.useState(0);
	const clearUnread = React.useCallback(() => {
		unreadIds.current.clear();
		setUnread(0);
	}, []);
	const { scrollerRef, contentRef, following, scheduleFollow, resume } =
		useSubtitleAutoFollow(clearUnread);
	// biome-ignore lint/correctness/useExhaustiveDependencies: Display changes can resize captions without changing the received lines.
	React.useLayoutEffect(() => {
		scheduleFollow();
	}, [displayMode, activeTargetLanguage, scheduleFollow]);
	const knownSources = React.useRef(
		new Set(lines.filter((line) => line.sourceText).map((line) => line.id)),
	);
	const knownTranslations = React.useRef(
		new Set(
			lines.flatMap((line) =>
				Object.entries(line.targetTexts)
					.filter(([, text]) => Boolean(text))
					.map(([language]) => `${line.id}:${language}`),
			),
		),
	);
	React.useEffect(() => {
		knownSources.current = new Set(
			lines.filter((line) => line.sourceText).map((line) => line.id),
		);
		const next = new Set<string>();
		for (const line of lines) {
			for (const [language, text] of Object.entries(line.targetTexts)) {
				if (text) next.add(`${line.id}:${language}`);
			}
		}
		knownTranslations.current = next;
	}, [lines]);
	React.useEffect(() => {
		if (!lines.length) {
			previousContent.current.clear();
			unreadIds.current.clear();
			following.current = true;
			setUnread(0);
			return;
		}
		const nextContent = new Map(
			lines.map((line) => [
				line.id,
				JSON.stringify([line.sourceText, line.targetTexts]),
			]),
		);
		if (!following.current) {
			for (const [id, content] of nextContent) {
				if (previousContent.current.get(id) !== content)
					unreadIds.current.add(id);
			}
			previousContent.current = nextContent;
			setUnread(unreadIds.current.size);
			return;
		}
		previousContent.current = nextContent;
		unreadIds.current.clear();

		scheduleFollow();
	}, [lines, following, scheduleFollow]);
	return (
		<div className="live-subtitle-region">
			<div
				className="live-subtitle-scroll"
				ref={scrollerRef}
				role="log"
				aria-label={t("mobile.liveCaptions")}
				aria-live="off"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: The scroll region is keyboard navigable.
				tabIndex={0}
			>
				<div className="live-subtitle-content" ref={contentRef}>
					{lines.length ? (
						lines.map((line) => {
							const member = members.find(
								(item) =>
									item.rtcUid === line.speakerUid ||
									item.userId === line.speakerUid,
							);
							const name = member?.displayName || line.speakerUid;
							const sourcePending = line.sourceFragments?.length
								? line.sourceFragments.some((f) => !f.isFinal)
								: !line.isFinal;
							const targetPending = line.targetTextFragments?.[
								activeTargetLanguage
							]?.length
								? line.targetTextFragments[activeTargetLanguage].some(
										(f) => !f.isFinal,
									)
								: !line.isFinal;
							const target = line.targetTexts[activeTargetLanguage];
							const isBilingual =
								displayMode === "both" && Boolean(line.sourceText && target);
							return (
								<article
									key={line.id}
									className={`live-subtitle-item${isBilingual ? " live-subtitle-item--bilingual" : ""}`}
									data-line-id={line.id}
								>
									<header>
										<span className="live-speaker-avatar" aria-hidden="true">
											{Array.from(name)[0]}
										</span>
										<span dir="auto">{name}</span>
										<time>
											{new Date(
												line.startedAt ?? line.updatedAt,
											).toLocaleTimeString([], {
												hour: "2-digit",
												minute: "2-digit",
											})}
										</time>
									</header>
									{displayMode !== "target" && line.sourceText ? (
										<p
											className="live-source"
											dir={
												line.sourceLanguage
													? languageDirection(line.sourceLanguage)
													: "auto"
											}
										>
											<LiveTranslation
												text={line.sourceText}
												language={line.sourceLanguage ?? "source"}
												pending={sourcePending}
												animate
												animateOnMount={!knownSources.current.has(line.id)}
												onRender={scheduleFollow}
											/>
										</p>
									) : null}
									{displayMode !== "source" && target ? (
										<p
											className="live-target"
											dir={languageDirection(activeTargetLanguage)}
										>
											<LiveTranslation
												text={target}
												language={activeTargetLanguage}
												pending={targetPending}
												animate
												onRender={scheduleFollow}
												animateOnMount={
													!knownTranslations.current.has(
														`${line.id}:${activeTargetLanguage}`,
													)
												}
											/>
										</p>
									) : null}
								</article>
							);
						})
					) : (
						<p className="live-empty">{t("mobile.waitingSource")}</p>
					)}
				</div>
			</div>
			{unread > 0 ? (
				<button className="live-new-captions" type="button" onClick={resume}>
					↓ {t("mobile.newCaptions", { count: unread })}
				</button>
			) : null}
		</div>
	);
}
