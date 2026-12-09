import { Bold, Italic } from "lucide-react";
import { useRef, useState } from "react";
import irteLogo from "../assets/irte-logo.svg";
import type { CaptionViewerSettings } from "./caption-store";
import {
	DEFAULT_QR_SETTINGS,
	isHexColor,
	QR_MAX_IMAGE_BYTES,
	type QrSettings,
	type QrTitle,
} from "./qr-settings";
import { useInputDraft } from "./use-input-draft";
import { CAPTION_OPACITY_OPTIONS } from "./viewer-settings";

function TitleEditor({
	title,
	index,
	onChange,
}: {
	title: QrTitle;
	index: number;
	onChange: (value: QrTitle) => void;
}) {
	const fontSizeInput = useInputDraft(String(title.fontSize));
	const colorInput = useInputDraft(title.color);
	const textInput = useInputDraft(title.text);
	const fontSize = fontSizeInput.draft;
	const color = colorInput.draft;
	const finishFontSizeEditing = () => {
		const parsed = Number(fontSize);
		const next =
			fontSize.trim() && Number.isFinite(parsed)
				? Math.max(10, Math.min(48, Math.round(parsed)))
				: title.fontSize;
		fontSizeInput.finish(String(next));
		if (next !== title.fontSize) onChange({ ...title, fontSize: next });
	};
	const valid = isHexColor(color);
	const label = index < 2 ? `主标题 ${index + 1}` : `副标题 ${index - 1}`;
	return (
		<fieldset className="qr-title-editor">
			<legend>{label}</legend>
			<fieldset className="qr-format-bar" aria-label={`${label}格式`}>
				<input
					type="number"
					aria-label={`标题 ${index + 1} 字号`}
					min={10}
					max={48}
					value={fontSize}
					onFocus={fontSizeInput.onFocus}
					onChange={(e) => {
						fontSizeInput.setDraft(e.target.value);
						const next = Number(e.target.value);
						if (/^\d+$/.test(e.target.value) && next >= 10 && next <= 48)
							onChange({ ...title, fontSize: next });
					}}
					onBlur={finishFontSizeEditing}
					onKeyDown={(e) => {
						if (e.key === "Enter") e.currentTarget.blur();
					}}
				/>
				<input
					type="color"
					aria-label={`标题 ${index + 1} 选取颜色`}
					value={title.color}
					onChange={(e) => {
						colorInput.setDraft(e.target.value);
						onChange({ ...title, color: e.target.value });
					}}
				/>
				<input
					className="qr-color-value"
					aria-label={`标题 ${index + 1} 颜色`}
					value={color}
					maxLength={7}
					spellCheck={false}
					aria-invalid={!valid}
					onFocus={colorInput.onFocus}
					onBlur={() => {
						colorInput.finish(valid ? color : title.color);
						if (valid && color !== title.color) onChange({ ...title, color });
					}}
					onChange={(e) => {
						colorInput.setDraft(e.target.value);
						if (isHexColor(e.target.value))
							onChange({ ...title, color: e.target.value });
					}}
				/>
				<button
					type="button"
					title="加粗"
					aria-label={`标题 ${index + 1} 加粗`}
					aria-pressed={title.bold}
					onClick={() => onChange({ ...title, bold: !title.bold })}
				>
					<Bold size={16} />
				</button>
				<button
					type="button"
					title="斜体"
					aria-label={`标题 ${index + 1} 斜体`}
					aria-pressed={title.italic}
					onClick={() => onChange({ ...title, italic: !title.italic })}
				>
					<Italic size={16} />
				</button>
			</fieldset>
			<textarea
				aria-label={`标题 ${index + 1} 内容`}
				rows={2}
				maxLength={200}
				value={textInput.draft}
				onFocus={textInput.onFocus}
				onChange={(e) => {
					textInput.setDraft(e.target.value);
					onChange({ ...title, text: e.target.value });
				}}
				onBlur={() => {
					textInput.finish(textInput.draft);
					if (textInput.draft !== title.text)
						onChange({ ...title, text: textInput.draft });
				}}
			/>
			{!valid ? <p role="alert">请输入六位十六进制颜色，例如 #EDF5FF</p> : null}
		</fieldset>
	);
}

export function QrSettingsPanel({
	settings,
	onChange,
	captionOpacity,
	onCaptionOpacityChange,
}: {
	settings: QrSettings;
	captionOpacity?: CaptionViewerSettings["opacity"];
	onCaptionOpacityChange?: (value: CaptionViewerSettings["opacity"]) => void;
	onChange: (value: QrSettings) => void;
}) {
	const [error, setError] = useState("");
	const fileRef = useRef<HTMLInputElement>(null);
	return (
		<div className="qr-settings">
			<button
				type="button"
				className="qr-reset"
				aria-label="恢复二维码默认配置"
				onClick={() => onChange(structuredClone(DEFAULT_QR_SETTINGS))}
			>
				恢复默认配置
			</button>
			<div className="qr-setting-row">
				<span>二维码</span>
				<button
					className="qr-toggle"
					type="button"
					role="switch"
					aria-label="显示二维码"
					aria-checked={settings.visible}
					onClick={() => onChange({ ...settings, visible: !settings.visible })}
				>
					<span />
				</button>
			</div>
			<div className="qr-setting-row">
				<span>二维码位置</span>
				<fieldset className="qr-position" aria-label="二维码位置">
					{(["left", "right", "top"] as const).map((position, i) => (
						<button
							key={position}
							type="button"
							aria-pressed={settings.position === position}
							onClick={() => onChange({ ...settings, position })}
						>
							{["左侧", "右侧", "顶部"][i]}
						</button>
					))}
				</fieldset>
			</div>
			<label className="qr-setting-row">
				二维码背景不透明度
				<select
					value={settings.opacity}
					onChange={(e) =>
						onChange({ ...settings, opacity: Number(e.target.value) })
					}
				>
					{[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((opacity) => (
						<option key={opacity} value={opacity}>
							{opacity}%
						</option>
					))}
				</select>
			</label>
			{onCaptionOpacityChange ? (
				<label className="qr-setting-row">
					字幕背景不透明度
					<select
						value={captionOpacity ?? 100}
						onChange={(event) =>
							onCaptionOpacityChange(
								Number(event.target.value) as CaptionViewerSettings["opacity"],
							)
						}
					>
						{CAPTION_OPACITY_OPTIONS.map(({ value }) => (
							<option key={value} value={value}>
								{value}%
							</option>
						))}
					</select>
				</label>
			) : null}
			<fieldset className="qr-logo-controls">
				<legend>活动标志</legend>
				<div className="qr-logo-picker">
					<img src={settings.logo ?? irteLogo} alt="当前活动标志" />
					<button type="button" onClick={() => fileRef.current?.click()}>
						更换图片
					</button>
				</div>
				<input
					type="file"
					ref={fileRef}
					hidden
					aria-label="上传活动标志"
					accept="image/png,image/jpeg,image/webp"
					onChange={async (e) => {
						const file = e.target.files?.[0];
						e.target.value = "";
						if (!file) return;
						if (
							!["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
							file.size > QR_MAX_IMAGE_BYTES
						) {
							setError("请选择不超过 2 MB 的 PNG、JPEG 或 WebP 图片。");
							return;
						}
						const reader = new FileReader();
						reader.onload = () => {
							if (typeof reader.result === "string") {
								const dataUrl = reader.result;
								const preview = new Image();
								preview.onload = () => {
									onChange({ ...settings, logo: dataUrl });
									setError("");
								};
								preview.onerror = () =>
									setError("图片无法解码，请选择有效图片");
								preview.src = dataUrl;
							}
						};
						reader.onerror = () => setError("图片读取失败");
						reader.readAsDataURL(file);
					}}
				/>
			</fieldset>
			{error ? <p role="alert">{error}</p> : null}
			{settings.logo ? (
				<button
					type="button"
					onClick={() => onChange({ ...settings, logo: null })}
				>
					移除活动标志
				</button>
			) : null}
			{settings.titles.map((title, index) => (
				<TitleEditor
					// biome-ignore lint/suspicious/noArrayIndexKey: Four fixed title slots preserve editor state.
					key={`title-${index + 1}`}
					title={title}
					index={index}
					onChange={(next) =>
						onChange({
							...settings,
							titles: settings.titles.map((item, i) =>
								i === index ? next : item,
							),
						})
					}
				/>
			))}
		</div>
	);
}
