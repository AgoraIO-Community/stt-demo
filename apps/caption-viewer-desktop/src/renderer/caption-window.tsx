import {
	type CSSProperties,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import type { PluginCaptionUpsertMessage } from "../protocol/plugin-protocol";
import type {
	CaptionViewerSettings,
	CaptionViewportState,
	ProjectedCaptionLine,
} from "./caption-store";
import { MAX_CAPTION_LINES, projectVisibleLines } from "./caption-store";

import { LiveCaptionText } from "./live-caption-text";

type CaptionWindowProps = {
	lines: PluginCaptionUpsertMessage[];
	settings: CaptionViewerSettings;
	serverStatus: "waiting" | "connected" | "reconnecting";
	viewport: CaptionViewportState;
	onViewportChange: (viewport: CaptionViewportState) => void;
};

function CaptionLine({
	line,
	current,
	settings,
	knownSource,
	knownTarget,
	onRender,
}: {
	knownSource: boolean;
	knownTarget: boolean;
	onRender: (text?: HTMLElement | null) => void;
	line: ProjectedCaptionLine;
	current: boolean;
	settings: CaptionViewerSettings;
}) {
	const sourceRef = useRef<HTMLParagraphElement>(null);
	const targetRef = useRef<HTMLParagraphElement>(null);
	const followSource = useCallback(
		() => onRender(sourceRef.current),
		[onRender],
	);
	const followTarget = useCallback(
		() => onRender(targetRef.current),
		[onRender],
	);
	const nickname =
		settings.nicknameMode === "room"
			? line.speaker.nickname
			: settings.unifiedNickname?.trim() || "声网";
	const sourcePending = current && !(line.sourceFinal ?? line.isFinal);
	const targetPending =
		current &&
		!(line.translationFinals?.[settings.activeTargetLanguage] ?? line.isFinal);
	return (
		<article
			className={`caption-line ${current ? "is-current" : "is-completed"}`}
		>
			<div className="caption-line-body">
				<header className="caption-line-meta">
					<strong dir="auto">{nickname}</strong>
				</header>
				{line.sourceText ? (
					<p
						ref={sourceRef}
						className="caption-source"
						dir={
							line.sourceLanguage
								? /^(ar|he|fa|ur)(-|$)/i.test(line.sourceLanguage)
									? "rtl"
									: "ltr"
								: "auto"
						}
					>
						<LiveCaptionText
							text={line.sourceText}
							language={line.sourceLanguage ?? "source"}
							pending={sourcePending}
							animate
							animateOnMount={!knownSource}
							onRender={followSource}
						/>
					</p>
				) : null}
				{line.targetText !== undefined ? (
					<p
						ref={targetRef}
						className="caption-target"
						dir={
							/^(ar|he|fa|ur)(-|$)/i.test(settings.activeTargetLanguage)
								? "rtl"
								: "ltr"
						}
					>
						{line.targetText ? (
							<LiveCaptionText
								text={line.targetText}
								language={settings.activeTargetLanguage}
								pending={targetPending}
								animate
								animateOnMount={!knownTarget}
								onRender={followTarget}
							/>
						) : (
							<output
								className="caption-caret is-waiting"
								aria-label="等待译文"
							/>
						)}
					</p>
				) : null}
			</div>
		</article>
	);
}

export function CaptionWindow({
	lines,
	settings,
	serverStatus,
	viewport,
	onViewportChange,
}: CaptionWindowProps) {
	const scrollerRef = useRef<HTMLDivElement | null>(null);
	const contentRef = useRef<HTMLDivElement | null>(null);
	const dragging = useRef(false);
	const inputDirection = useRef(0);
	const viewportActions = useRef({ viewport, onViewportChange });
	viewportActions.current = { viewport, onViewportChange };
	const previousHeight = useRef(0);
	const down = settings.scrollDirection === "down";
	const scrollState = useRef({ down, autoFollow: viewport.autoFollow });
	scrollState.current = { down, autoFollow: viewport.autoFollow };
	const pendingTexts = useRef(new Set<HTMLElement>());
	const scrollFrame = useRef<number | null>(null);
	const refreshTextLayout = useRef(false);
	const projectedLines = useMemo(
		() => projectVisibleLines(lines, settings),
		[lines, settings],
	);
	const knownSource = useRef(
		new Set(lines.filter((l) => l.sourceText).map((l) => l.lineId)),
	);
	const knownTarget = useRef(
		new Set(
			lines.flatMap((l) =>
				Object.keys(l.translations).map(
					(language) => `${l.lineId}:${language}`,
				),
			),
		),
	);
	useEffect(() => {
		knownSource.current = new Set(
			lines.filter((l) => l.sourceText).map((l) => l.lineId),
		);
		knownTarget.current = new Set(
			lines.flatMap((l) =>
				Object.keys(l.translations).map(
					(language) => `${l.lineId}:${language}`,
				),
			),
		);
	}, [lines]);
	// Keep this callback stable: changing it re-runs every historical text's
	// layout effect. Only changed text nodes join the next shared scroll frame.
	const followRender = useCallback((text?: HTMLElement | null) => {
		if (text) pendingTexts.current.add(text);
		// A hidden window can pause animation frames while captions keep arriving.
		if (pendingTexts.current.size > MAX_CAPTION_LINES * 2) {
			for (const element of pendingTexts.current) {
				if (!element.isConnected) pendingTexts.current.delete(element);
			}
		}
		if (scrollFrame.current !== null) return;
		scrollFrame.current = requestAnimationFrame(() => {
			scrollFrame.current = null;
			const scroller = scrollerRef.current;
			if (!scroller) return;
			if (refreshTextLayout.current) {
				for (const element of scroller.querySelectorAll<HTMLElement>(
					".caption-source, .caption-target",
				))
					pendingTexts.current.add(element);
				refreshTextLayout.current = false;
			}
			for (const element of pendingTexts.current) {
				if (scroller.contains(element))
					element.scrollTop = element.scrollHeight;
			}
			pendingTexts.current.clear();
			const height = scroller.scrollHeight;
			const state = scrollState.current;
			if (!dragging.current && state.autoFollow)
				scroller.scrollTop = state.down ? 0 : height;
			else if (!dragging.current && state.down && previousHeight.current)
				scroller.scrollTop += height - previousHeight.current;
			previousHeight.current = height;
		});
	}, []);
	useEffect(() => {
		const el = scrollerRef.current;
		if (!el) return;
		let touchY: number | null = null;
		let dragStart: number | null = null;
		let dragMoved = false;
		const atLatest = () =>
			scrollState.current.down
				? el.scrollTop <= 50
				: el.scrollHeight - el.scrollTop - el.clientHeight <= 50;
		const setFollowing = (autoFollow: boolean) => {
			if (scrollState.current.autoFollow === autoFollow) return;
			scrollState.current.autoFollow = autoFollow;
			const { viewport, onViewportChange } = viewportActions.current;
			onViewportChange({
				autoFollow,
				newCaptionCount: autoFollow ? 0 : viewport.newCaptionCount,
			});
			if (autoFollow) followRender();
		};
		const input = (delta: number) => {
			if (!delta || el.scrollHeight <= el.clientHeight) return;
			inputDirection.current = Math.sign(delta);
			const towardHistory = scrollState.current.down ? delta > 0 : delta < 0;
			if (towardHistory) setFollowing(false);
			else if (atLatest()) setFollowing(true);
		};
		const wheel = (event: WheelEvent) => {
			if (!event.ctrlKey && Math.abs(event.deltaY) >= Math.abs(event.deltaX))
				input(event.deltaY);
		};
		const keydown = (event: KeyboardEvent) => {
			if (
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				(event.target instanceof Element &&
					event.target.closest("input, textarea, select, [contenteditable]"))
			)
				return;
			if (["ArrowUp", "PageUp", "Home"].includes(event.key)) input(-1);
			else if (["ArrowDown", "PageDown", "End"].includes(event.key)) input(1);
			else if (event.key === " ") input(event.shiftKey ? -1 : 1);
		};
		const touchstart = (event: TouchEvent) => {
			inputDirection.current = 0;
			touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
		};
		const touchmove = (event: TouchEvent) => {
			if (touchY === null || event.touches.length !== 1) return;
			const next = event.touches[0].clientY;
			input(touchY - next);
			touchY = next;
		};
		// Preserve input direction until native inertia/keyboard scrolling finishes.
		const touchend = () => {
			touchY = null;
		};
		const clearInput = () => {
			inputDirection.current = 0;
			touchY = null;
		};
		const scroll = () => {
			if (dragStart !== null) {
				if (Math.abs(el.scrollTop - dragStart) > 1) {
					dragMoved = true;
					setFollowing(false);
				}
				return;
			}
			// A layout/programmatic scroll must never pause or resume history reading.
			const towardLatest = scrollState.current.down
				? inputDirection.current < 0
				: inputDirection.current > 0;
			if (towardLatest && atLatest()) setFollowing(true);
		};
		const pointerdown = (event: PointerEvent) => {
			if (
				event.button !== 0 ||
				event.pointerType !== "mouse" ||
				event.target !== el ||
				el.scrollHeight <= el.clientHeight
			)
				return;
			const rect = el.getBoundingClientRect();
			const gutter = Math.max(16, el.offsetWidth - el.clientWidth);
			if (
				event.clientX > rect.left + gutter &&
				event.clientX < rect.right - gutter
			)
				return;
			dragStart = el.scrollTop;
			dragMoved = false;
			dragging.current = true;
			clearInput();
		};
		const finishDrag = () => {
			if (dragStart === null) return;
			const moved = dragMoved || Math.abs(el.scrollTop - dragStart) > 1;
			dragStart = null;
			dragging.current = false;
			if (moved) setFollowing(atLatest());
			if (scrollState.current.autoFollow) followRender();
		};
		const blur = () => {
			clearInput();
			finishDrag();
		};
		el.addEventListener("wheel", wheel, { passive: true });
		el.addEventListener("keydown", keydown);
		el.addEventListener("touchstart", touchstart, { passive: true });
		el.addEventListener("touchmove", touchmove, { passive: true });
		el.addEventListener("touchend", touchend);
		el.addEventListener("touchcancel", clearInput);
		el.addEventListener("scroll", scroll, { passive: true });
		el.addEventListener("scrollend", clearInput);
		el.addEventListener("pointerdown", pointerdown);
		window.addEventListener("pointerup", finishDrag, true);
		window.addEventListener("pointercancel", finishDrag, true);
		window.addEventListener("blur", blur);
		return () => {
			dragging.current = false;
			clearInput();
			el.removeEventListener("wheel", wheel);
			el.removeEventListener("keydown", keydown);
			el.removeEventListener("touchstart", touchstart);
			el.removeEventListener("touchmove", touchmove);
			el.removeEventListener("touchend", touchend);
			el.removeEventListener("touchcancel", clearInput);
			el.removeEventListener("scroll", scroll);
			el.removeEventListener("scrollend", clearInput);
			el.removeEventListener("pointerdown", pointerdown);
			window.removeEventListener("pointerup", finishDrag, true);
			window.removeEventListener("pointercancel", finishDrag, true);
			window.removeEventListener("blur", blur);
		};
	}, [followRender]);
	const displayed = down ? [...projectedLines].reverse() : projectedLines;
	const captionStyle = {
		"--caption-text-height":
			typeof settings.maxCaptionRows === "number"
				? `${settings.targetFontSize * 1.35 * settings.maxCaptionRows}px`
				: "none",
		"--caption-source-font-size": `${settings.targetFontSize}px`,
		"--caption-target-font-size": `${settings.targetFontSize}px`,
		"--caption-source-color": settings.sourceColor,
		"--caption-target-color": settings.targetColor,
	} as CSSProperties;
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller || !projectedLines.length) {
			previousHeight.current = 0;
			return;
		}
		if (viewport.autoFollow || down) followRender();
		else if (
			scrollFrame.current !== null &&
			!pendingTexts.current.size &&
			!refreshTextLayout.current
		) {
			cancelAnimationFrame(scrollFrame.current);
			scrollFrame.current = null;
		}
	}, [down, projectedLines, viewport.autoFollow, followRender]);
	// Wrapping and clipping can change for historical text after a layout edit.
	// Refresh it once for that layout, rather than once per text animation tick.
	// biome-ignore lint/correctness/useExhaustiveDependencies: Layout settings can rewrap unchanged historical text.
	useLayoutEffect(() => {
		if (!scrollerRef.current?.querySelector(".caption-line")) return;
		refreshTextLayout.current = true;
		followRender();
	}, [
		settings.targetFontSize,
		settings.maxCaptionRows,
		settings.contentMode,
		settings.activeTargetLanguage,
		settings.displayRows,
		followRender,
	]);
	useLayoutEffect(() => {
		const scroller = scrollerRef.current;
		if (!scroller || typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(() => {
			refreshTextLayout.current = true;
			followRender();
		});
		observer.observe(scroller);
		if (contentRef.current) observer.observe(contentRef.current);
		return () => observer.disconnect();
	}, [followRender]);
	useLayoutEffect(
		() => () => {
			if (scrollFrame.current !== null)
				cancelAnimationFrame(scrollFrame.current);
			scrollFrame.current = null;
			pendingTexts.current.clear();
		},
		[],
	);
	const jump = () => {
		inputDirection.current = 0;
		scrollState.current.autoFollow = true;
		if (scrollerRef.current)
			scrollerRef.current.scrollTop = down
				? 0
				: scrollerRef.current.scrollHeight;
		onViewportChange({ autoFollow: true, newCaptionCount: 0 });
	};
	return (
		<section
			className="caption-viewport"
			style={captionStyle}
			data-display-rows={String(settings.displayRows)}
			data-direction={down ? "down" : "up"}
			aria-label="字幕窗口"
		>
			{serverStatus === "reconnecting" ? (
				<div className="reconnecting-banner" aria-live="polite">
					重新连接中...
				</div>
			) : null}
			<div
				ref={scrollerRef}
				className="caption-list caption-list-scroll"
				style={down ? { overflowAnchor: "none" } : undefined}
				role="log"
				aria-live="off"
				// biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable captions must be keyboard reachable.
				tabIndex={0}
				aria-label="实时字幕内容"
			>
				<div ref={contentRef} className="caption-stack">
					{displayed.length ? (
						displayed.map((line) => (
							<CaptionLine
								key={line.lineId}
								line={line}
								current={line.lineId === lines.at(-1)?.lineId}
								settings={settings}
								knownSource={knownSource.current.has(line.lineId)}
								knownTarget={knownTarget.current.has(
									`${line.lineId}:${settings.activeTargetLanguage}`,
								)}
								onRender={followRender}
							/>
						))
					) : (
						<div className="empty-caption-state">Waiting for captions…</div>
					)}
				</div>
			</div>
			{!viewport.autoFollow ? (
				<button
					className="scroll-badge"
					type="button"
					onClick={jump}
					title={down ? "返回顶部最新字幕" : "返回底部最新字幕"}
					aria-label={down ? "返回顶部最新字幕" : "返回底部最新字幕"}
				>
					{down ? "↑" : "↓"} {viewport.newCaptionCount || ""}
				</button>
			) : null}
		</section>
	);
}
