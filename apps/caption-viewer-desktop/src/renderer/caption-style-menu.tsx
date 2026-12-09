import { ChevronDown, Type } from "lucide-react";
import {
	type CSSProperties,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import type { CaptionViewerSettings } from "./caption-store";
import { useInputDraft } from "./use-input-draft";
import {
	MAX_CAPTION_FONT_SIZE,
	MIN_CAPTION_FONT_SIZE,
} from "./viewer-settings";

type CaptionStyleMenuProps = {
	settings: CaptionViewerSettings;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onChange: (settings: CaptionViewerSettings) => void;
};

type TextStyleSectionProps = {
	label: "原文" | "译文";
	fontSize: number;
	color: string;
	onFontSizeChange: (fontSize: number) => void;
	onColorChange: (color: string) => void;
};

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const CAPTION_STYLE_POPOVER_WIDTH = 320;

const clampFontSize = (value: number) =>
	Math.min(
		MAX_CAPTION_FONT_SIZE,
		Math.max(MIN_CAPTION_FONT_SIZE, Math.round(value)),
	);

function TextStyleSection({
	label,
	fontSize,
	color,
	onFontSizeChange,
	onColorChange,
}: TextStyleSectionProps) {
	const fontSizeInput = useInputDraft(String(fontSize));
	const colorInput = useInputDraft(color);
	const fontSizeDraft = fontSizeInput.draft;
	const colorDraft = colorInput.draft;

	const handleFontSizeDraftChange = (value: string) => {
		fontSizeInput.setDraft(value);
		if (!/^\d+$/.test(value)) {
			return;
		}
		const nextFontSize = Number(value);
		if (
			nextFontSize >= MIN_CAPTION_FONT_SIZE &&
			nextFontSize <= MAX_CAPTION_FONT_SIZE
		) {
			onFontSizeChange(nextFontSize);
		}
	};

	const finishFontSizeEditing = () => {
		const parsed = Number(fontSizeDraft);
		if (!Number.isFinite(parsed) || fontSizeDraft.trim() === "") {
			fontSizeInput.finish(String(fontSize));
			return;
		}
		const nextFontSize = clampFontSize(parsed);
		fontSizeInput.finish(String(nextFontSize));
		if (nextFontSize !== fontSize) {
			onFontSizeChange(nextFontSize);
		}
	};

	const handleColorDraftChange = (value: string) => {
		colorInput.setDraft(value);
		if (HEX_COLOR_PATTERN.test(value)) {
			onColorChange(value.toLowerCase());
		}
	};

	return (
		<fieldset className="caption-style-section">
			<legend>{label}</legend>
			<div className="caption-style-row">
				<label htmlFor={`${label}-font-size-range`}>字号</label>
				<input
					id={`${label}-font-size-range`}
					className="caption-font-size-range"
					type="range"
					min={MIN_CAPTION_FONT_SIZE}
					max={Math.max(48, fontSize)}
					step={1}
					value={fontSize}
					aria-label={`${label}字号滑杆`}
					onChange={(event) => onFontSizeChange(Number(event.target.value))}
				/>
				<div className="caption-font-size-input">
					<input
						type="number"
						min={MIN_CAPTION_FONT_SIZE}
						max={MAX_CAPTION_FONT_SIZE}
						step={1}
						value={fontSizeDraft}
						aria-label={`${label}字号`}
						onFocus={fontSizeInput.onFocus}
						onChange={(event) => handleFontSizeDraftChange(event.target.value)}
						onBlur={finishFontSizeEditing}
						onKeyDown={(event) => {
							if (event.key === "Enter") {
								event.currentTarget.blur();
							}
						}}
					/>
					<span>px</span>
				</div>
			</div>
			<div className="caption-style-row">
				<label htmlFor={`${label}-color-text`}>颜色</label>
				<input
					className="caption-color-picker"
					type="color"
					value={color}
					aria-label={`${label}颜色取色器`}
					onChange={(event) => {
						const nextColor = event.target.value.toLowerCase();
						colorInput.setDraft(nextColor);
						onColorChange(nextColor);
					}}
				/>
				<input
					id={`${label}-color-text`}
					className="caption-color-text"
					type="text"
					value={colorDraft}
					maxLength={7}
					spellCheck={false}
					aria-label={`${label}颜色十六进制`}
					onFocus={colorInput.onFocus}
					onChange={(event) => handleColorDraftChange(event.target.value)}
					onBlur={() => {
						const next = HEX_COLOR_PATTERN.test(colorDraft)
							? colorDraft.toLowerCase()
							: color;
						colorInput.finish(next);
						if (next !== color) onColorChange(next);
					}}
				/>
			</div>
		</fieldset>
	);
}

export function CaptionStyleMenu({
	settings,
	open,
	onOpenChange,
	onChange,
}: CaptionStyleMenuProps) {
	const rootRef = useRef<HTMLDivElement | null>(null);
	const popoverRef = useRef<HTMLDivElement | null>(null);
	const [position, setPosition] = useState<CSSProperties>({
		left: 8,
		bottom: 8,
	});

	useLayoutEffect(() => {
		if (!open || !rootRef.current) {
			return;
		}
		const rect = rootRef.current.getBoundingClientRect();
		const left = Math.max(
			8,
			Math.min(rect.left, window.innerWidth - CAPTION_STYLE_POPOVER_WIDTH - 8),
		);
		setPosition({
			left,
			bottom: Math.max(8, window.innerHeight - rect.top + 8),
		});
	}, [open]);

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
				aria-label={`字幕样式：原文 ${settings.sourceFontSize}px / 译文 ${settings.targetFontSize}px`}
				aria-haspopup="dialog"
				aria-expanded={open}
				onClick={() => onOpenChange(!open)}
			>
				<Type aria-hidden="true" size={17} strokeWidth={1.8} />
				<span className="control-label">字幕样式</span>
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
							className="caption-style-popover"
							role="dialog"
							aria-label="字幕样式"
							ref={popoverRef}
							style={position}
						>
							<TextStyleSection
								label="原文"
								fontSize={settings.sourceFontSize}
								color={settings.sourceColor}
								onFontSizeChange={(sourceFontSize) =>
									onChange({ ...settings, sourceFontSize })
								}
								onColorChange={(sourceColor) =>
									onChange({ ...settings, sourceColor })
								}
							/>
							<TextStyleSection
								label="译文"
								fontSize={settings.targetFontSize}
								color={settings.targetColor}
								onFontSizeChange={(targetFontSize) =>
									onChange({ ...settings, targetFontSize })
								}
								onColorChange={(targetColor) =>
									onChange({ ...settings, targetColor })
								}
							/>
						</div>,
						document.body,
					)
				: null}
		</div>
	);
}
