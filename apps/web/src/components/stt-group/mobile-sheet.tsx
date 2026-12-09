import * as React from "react";
import { useT } from "#/lib/i18n";
export function MobileSheet({
	title,
	onClose,
	children,
}: {
	title: string;
	onClose: () => void;
	children: React.ReactNode;
}) {
	const t = useT();
	const ref = React.useRef<HTMLDialogElement>(null);
	const closeRef = React.useRef(onClose);
	closeRef.current = onClose;
	React.useEffect(() => {
		const el = ref.current;
		const previous = document.activeElement;
		if (el?.showModal) el.showModal();
		else el?.setAttribute("open", "");
		return () => {
			el?.close?.();
			if (previous instanceof HTMLElement) previous.focus();
		};
	}, []);
	return (
		<dialog
			className="mobile-sheet"
			ref={ref}
			aria-label={title}
			onKeyDown={(event) => {
				if (event.key === "Escape") {
					event.preventDefault();
					onClose();
				}
			}}
			onCancel={(e) => {
				e.preventDefault();
				closeRef.current();
			}}
			onClick={(e) => {
				if (e.target === e.currentTarget) {
					const rect = e.currentTarget.getBoundingClientRect();
					if (
						e.clientY < rect.top ||
						e.clientX < rect.left ||
						e.clientX > rect.right
					)
						onClose();
				}
			}}
		>
			<div className="mobile-sheet-handle" aria-hidden="true" />
			<header>
				<h2>{title}</h2>
				<button type="button" aria-label={t("common.close")} onClick={onClose}>
					×
				</button>
			</header>
			{children}
		</dialog>
	);
}
