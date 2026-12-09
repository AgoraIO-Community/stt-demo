import { useCallback, useEffect, useRef, useState } from "react";

export function useChromeVisibility(paused: boolean) {
	const [visible, setVisible] = useState(true);
	const held = useRef(false);
	const hovered = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const reveal = useCallback(() => {
		setVisible(true);
		if (timer.current) clearTimeout(timer.current);
		timer.current = null;
		if (!paused)
			timer.current = setTimeout(() => {
				if (
					!held.current &&
					!hovered.current &&
					!document.activeElement?.closest(".caption-toolbar, .viewer-titlebar")
				)
					setVisible(false);
			}, 3000);
	}, [paused]);
	useEffect(() => {
		reveal();
		const unsubscribeActivity = window.captionViewer?.onWindowActivity(reveal);
		const events = [
			"pointermove",
			"pointerdown",
			"pointerup",
			"pointercancel",
			"touchstart",
			"keydown",
			"focusin",
			"focusout",
			"resize",
		];
		const activity = (event: Event) => {
			if (event.type === "pointermove" || event.type === "pointerdown")
				hovered.current = true;
			if (event.type === "pointerdown") held.current = true;
			if (event.type === "pointerup" || event.type === "pointercancel")
				held.current = false;
			reveal();
		};
		const enter = () => {
			hovered.current = true;
			reveal();
		};
		const leave = () => {
			hovered.current = false;
			if (
				!paused &&
				!held.current &&
				!document.activeElement?.closest(".caption-toolbar, .viewer-titlebar")
			) {
				if (timer.current) clearTimeout(timer.current);
				timer.current = null;
				setVisible(false);
			}
		};
		document.documentElement.addEventListener("pointerenter", enter);
		document.documentElement.addEventListener("pointerleave", leave);
		for (const event of events) window.addEventListener(event, activity);
		return () => {
			unsubscribeActivity?.();
			document.documentElement.removeEventListener("pointerenter", enter);
			document.documentElement.removeEventListener("pointerleave", leave);
			if (timer.current) clearTimeout(timer.current);
			for (const event of events) window.removeEventListener(event, activity);
		};
	}, [reveal, paused]);
	return visible;
}
