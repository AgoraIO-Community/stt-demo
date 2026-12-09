import * as React from "react";
import { mapRevealedGraphemes } from "../../../../../shared/captions/caption-reveal";

// Segment complete graphemes so emoji and combining marks never split mid-render.
function streamTokens(text: string) {
	return Array.from(
		new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
		({ segment }) => segment,
	);
}

export function LiveTranslation({
	text,
	language,
	pending,
	animate,
	animateOnMount,
	onRender,
}: {
	text: string;
	language: string;
	pending: boolean;
	animate: boolean;
	animateOnMount: boolean;
	onRender: () => void;
}) {
	const [visible, setVisible] = React.useState(() => ({
		language,
		text: animate && animateOnMount ? "" : text,
	}));
	const visibleRef = React.useRef(visible);
	const targetRef = React.useRef<string[] | null>(null);
	React.useEffect(() => {
		const next = streamTokens(text);
		const previous = targetRef.current ?? next;
		targetRef.current = next;
		const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
		const show = (next: string) => {
			visibleRef.current = { language, text: next };
			setVisible(visibleRef.current);
		};
		if (
			!animate ||
			media?.matches ||
			visibleRef.current.language !== language
		) {
			show(text);
			return;
		}
		const revealed = mapRevealedGraphemes(
			previous,
			next,
			streamTokens(visibleRef.current.text).length,
		);
		let prefix = next.slice(0, revealed).join("");
		show(prefix);
		const tokens = next.slice(revealed);
		if (!tokens.length) return;
		// Bound the reveal time so large complete results do not build a long backlog.
		const batchSize = Math.max(1, Math.ceil(tokens.length / 75));
		let index = 0;
		const startedAt = performance.now();
		const timer = window.setInterval(() => {
			const nextIndex = Math.min(
				tokens.length,
				Math.max(
					index + batchSize,
					Math.floor((performance.now() - startedAt) / 24) * batchSize,
				),
			);
			prefix += tokens.slice(index, nextIndex).join("");
			index = nextIndex;
			show(prefix);
			if (index >= tokens.length) window.clearInterval(timer);
		}, 24);
		const reduceMotion = () => {
			if (!media?.matches) return;
			window.clearInterval(timer);
			show(text);
		};
		media?.addEventListener("change", reduceMotion);
		return () => {
			window.clearInterval(timer);
			media?.removeEventListener("change", reduceMotion);
		};
	}, [text, language, animate]);
	const renderedText =
		animate && visible.language === language ? visible.text : text;
	React.useLayoutEffect(() => {
		if (renderedText) onRender();
	}, [renderedText, onRender]);
	return (
		<>
			{renderedText}
			{pending || renderedText !== text ? (
				<span className="live-caret" aria-hidden="true" />
			) : null}
		</>
	);
}
