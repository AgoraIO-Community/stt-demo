import * as React from "react";

export function useSubtitleAutoFollow(onResume: () => void) {
	const scrollerRef = React.useRef<HTMLDivElement>(null);
	const contentRef = React.useRef<HTMLDivElement>(null);
	const following = React.useRef(true);
	const frame = React.useRef<number | null>(null);
	const dragging = React.useRef(false);
	const cancelFollow = React.useCallback(() => {
		if (frame.current !== null) cancelAnimationFrame(frame.current);
		frame.current = null;
	}, []);
	const scheduleFollow = React.useCallback(() => {
		if (!following.current || dragging.current || frame.current !== null)
			return;
		frame.current = requestAnimationFrame(() => {
			frame.current = null;
			const el = scrollerRef.current;
			if (following.current && !dragging.current && el)
				el.scrollTop = el.scrollHeight;
		});
	}, []);
	const resume = React.useCallback(() => {
		following.current = true;
		onResume();
		scheduleFollow();
	}, [onResume, scheduleFollow]);

	React.useEffect(() => {
		const el = scrollerRef.current;
		const content = contentRef.current;
		if (!el || !content) return;
		let direction = 0;
		let touchY: number | null = null;
		let dragStart: { top: number; moved: boolean } | null = null;
		const atBottom = () =>
			el.scrollHeight - el.scrollTop - el.clientHeight <= 50;
		const pause = () => {
			following.current = false;
			cancelFollow();
		};
		const input = (delta: number) => {
			if (!delta) return;
			direction = Math.sign(delta);
			if (direction < 0 && el.scrollHeight > el.clientHeight) pause();
			if (direction > 0 && !following.current && atBottom()) resume();
		};
		const wheel = (event: WheelEvent) => {
			if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY))
				return;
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
			const up = ["ArrowUp", "PageUp", "Home"];
			const down = ["ArrowDown", "PageDown", "End"];
			if (
				up.includes(event.key) ||
				down.includes(event.key) ||
				event.key === " "
			) {
				input(
					up.includes(event.key) || (event.key === " " && event.shiftKey)
						? -1
						: 1,
				);
			}
		};
		const touchstart = (event: TouchEvent) => {
			touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
			direction = 0;
		};
		const touchmove = (event: TouchEvent) => {
			if (touchY === null || event.touches.length !== 1) return;
			const nextY = event.touches[0].clientY;
			input(touchY - nextY);
			touchY = nextY;
		};
		const touchend = () => {
			// Keep the direction for native inertia after the finger is lifted.
			touchY = null;
		};
		const clearInput = () => {
			direction = 0;
			touchY = null;
		};
		const scroll = () => {
			if (dragStart) {
				if (Math.abs(el.scrollTop - dragStart.top) > 1) {
					dragStart.moved = true;
					pause();
				}
				return;
			}
			// Layout and programmatic scroll events must never turn following off.
			if (direction > 0 && !following.current && atBottom()) resume();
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
			dragStart = { top: el.scrollTop, moved: false };
			dragging.current = true;
			clearInput();
			cancelFollow();
		};
		const finishDrag = () => {
			if (!dragStart) return;
			const moved =
				dragStart.moved || Math.abs(el.scrollTop - dragStart.top) > 1;
			dragStart = null;
			dragging.current = false;
			if (moved && atBottom()) resume();
			else if (moved) pause();
			else scheduleFollow();
		};
		const blur = () => {
			clearInput();
			finishDrag();
		};
		el.addEventListener("wheel", wheel, { passive: true });
		el.addEventListener("keydown", keydown);
		el.addEventListener("touchstart", touchstart, { passive: true });
		el.addEventListener("touchmove", touchmove, { passive: true });
		el.addEventListener("touchend", touchend, { passive: true });
		el.addEventListener("touchcancel", clearInput, { passive: true });
		el.addEventListener("scroll", scroll, { passive: true });
		el.addEventListener("scrollend", clearInput);
		el.addEventListener("pointerdown", pointerdown);
		window.addEventListener("pointerup", finishDrag, true);
		window.addEventListener("pointercancel", finishDrag, true);
		window.addEventListener("blur", blur);
		const observer =
			typeof ResizeObserver === "undefined"
				? null
				: new ResizeObserver(scheduleFollow);
		observer?.observe(el);
		observer?.observe(content);
		return () => {
			cancelFollow();
			dragging.current = false;
			observer?.disconnect();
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
	}, [cancelFollow, resume, scheduleFollow]);

	return { scrollerRef, contentRef, following, scheduleFollow, resume };
}
