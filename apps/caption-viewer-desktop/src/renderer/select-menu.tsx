import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import {
	type CSSProperties,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";

export type SelectMenuOption<T extends string | number> = {
	value: T;
	label: string;
};

type SelectMenuProps<T extends string | number> = {
	label: string;
	value: T;
	options: SelectMenuOption<T>[];
	icon: LucideIcon;
	open: boolean;
	placement?: "above" | "below";
	onOpenChange: (open: boolean) => void;
	onChange: (value: T) => void;
};

export function SelectMenu<T extends string | number>({
	label,
	value,
	options,
	icon: Icon,
	open,
	placement = "above",
	onOpenChange,
	onChange,
}: SelectMenuProps<T>) {
	const rootRef = useRef<HTMLDivElement | null>(null);
	const popoverRef = useRef<HTMLDivElement | null>(null);
	const [position, setPosition] = useState<CSSProperties>({
		left: 8,
		bottom: 8,
	});
	const selectedOption =
		options.find((option) => option.value === value) ?? options[0];

	useLayoutEffect(() => {
		if (!open || !rootRef.current) {
			return;
		}

		const rect = rootRef.current.getBoundingClientRect();
		const popoverWidth = 208;
		const left = Math.max(
			8,
			Math.min(rect.left, window.innerWidth - popoverWidth - 8),
		);
		setPosition(
			placement === "below"
				? { left, top: Math.max(8, rect.bottom + 8) }
				: { left, bottom: Math.max(8, window.innerHeight - rect.top + 8) },
		);
	}, [open, placement]);

	useEffect(() => {
		if (!open) {
			return;
		}

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onOpenChange(false);
			}
		};
		const handlePointerDown = (event: PointerEvent) => {
			const target = event.target as Node;
			if (
				!rootRef.current?.contains(target) &&
				!popoverRef.current?.contains(target)
			) {
				onOpenChange(false);
			}
		};

		document.addEventListener("keydown", handleKeyDown);
		document.addEventListener("pointerdown", handlePointerDown);
		return () => {
			document.removeEventListener("keydown", handleKeyDown);
			document.removeEventListener("pointerdown", handlePointerDown);
		};
	}, [open, onOpenChange]);

	return (
		<div className="select-menu" ref={rootRef}>
			<button
				className="toolbar-menu-trigger"
				type="button"
				aria-label={`${label}：${selectedOption?.label ?? value}`}
				aria-haspopup="menu"
				aria-expanded={open}
				onClick={() => onOpenChange(!open)}
			>
				<Icon aria-hidden="true" size={17} strokeWidth={1.8} />
				<span className="control-label">{selectedOption?.label ?? value}</span>
				<ChevronDown
					className="menu-chevron"
					aria-hidden="true"
					size={14}
					strokeWidth={2}
				/>
			</button>

			{open
				? createPortal(
						<div
							className="select-menu-popover"
							role="menu"
							aria-label={label}
							ref={popoverRef}
							style={position}
						>
							{options.map((option) => {
								const selected = option.value === value;
								return (
									<button
										className="select-menu-option"
										type="button"
										role="menuitemradio"
										aria-checked={selected}
										key={String(option.value)}
										onClick={() => {
											onChange(option.value);
											onOpenChange(false);
										}}
									>
										<span>{option.label}</span>
										{selected ? (
											<Check aria-hidden="true" size={15} strokeWidth={2.2} />
										) : null}
									</button>
								);
							})}
						</div>,
						document.body,
					)
				: null}
		</div>
	);
}
