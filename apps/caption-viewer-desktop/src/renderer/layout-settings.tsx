import { useEffect, useState } from "react";
import {
	getGridLanguages,
	resolveGridLanguage,
	SOURCE_LANGUAGE_KEY,
} from "./caption-grid";
import type { CaptionViewerSettings } from "./caption-store";
import { getTargetLanguageLabel } from "./toolbar";
import { useInputDraft } from "./use-input-draft";
import {
	clampGridDimension,
	DEFAULT_CAPTION_VIEWER_SETTINGS,
} from "./viewer-settings";

function NumberSetting({
	label,
	hint,
	value,
	min,
	max,
	onChange,
}: {
	label: string;
	hint: string;
	value: number;
	min: number;
	max?: number;
	onChange: (value: number) => void;
}) {
	const input = useInputDraft(String(value));
	const draft = input.draft;
	const commit = () => {
		const number =
			draft.trim() && Number.isFinite(Number(draft))
				? Math.max(
						min,
						Math.min(max ?? Number.MAX_SAFE_INTEGER, Math.round(Number(draft))),
					)
				: value;
		input.finish(String(number));
		onChange(number);
	};
	return (
		<label className="layout-number-setting">
			<span className="layout-number-setting__label">
				<strong>{label}</strong>
				<small>{hint}</small>
			</span>
			<input
				aria-label={label}
				type="number"
				min={min}
				max={max}
				value={draft}
				onFocus={input.onFocus}
				onChange={(event) => input.setDraft(event.target.value)}
				onBlur={commit}
				onKeyDown={(event) => {
					if (event.key === "Enter") {
						event.currentTarget.blur();
					}
				}}
			/>
		</label>
	);
}

export function LayoutSettings({
	settings,
	languages,
	sourceLanguages = [],
	onChange,
}: {
	settings: CaptionViewerSettings;
	languages: string[];
	sourceLanguages?: string[];
	onChange: (value: CaptionViewerSettings) => void;
}) {
	const update = (patch: Partial<CaptionViewerSettings>) =>
		onChange({ ...settings, ...patch });
	const grid = settings.layoutMode === "grid";
	const [customFont, setCustomFont] = useState(
		![12, 14, 18].includes(settings.targetFontSize),
	);
	const [nicknameDraft, setNicknameDraft] = useState(
		settings.unifiedNickname ?? "声网",
	);
	const [editingNickname, setEditingNickname] = useState(false);
	useEffect(() => {
		if (!editingNickname) setNicknameDraft(settings.unifiedNickname ?? "声网");
	}, [settings.unifiedNickname, editingNickname]);
	useEffect(() => {
		setCustomFont(![12, 14, 18].includes(settings.targetFontSize));
	}, [settings.targetFontSize]);
	const rows = clampGridDimension(settings.gridRows, 10, 9);
	const columns = clampGridDimension(settings.gridColumns, 3, 1);
	const options = getGridLanguages(sourceLanguages, languages);
	const gridLanguageLabel = (language: string) => {
		if (language === SOURCE_LANGUAGE_KEY && sourceLanguages.length > 1)
			return "Speaker";
		const code = language.startsWith(SOURCE_LANGUAGE_KEY)
			? language.slice(SOURCE_LANGUAGE_KEY.length + 1)
			: language;
		const resolvedCode = code || "zh-CN";
		const names: Record<string, string> = {
			"zh-CN": "中文",
			"en-US": "英语",
			"ja-JP": "日语",
			"ko-KR": "韩语",
			"fr-FR": "法语",
			"es-ES": "西班牙语",
			"de-DE": "德语",
			"pt-PT": "葡萄牙语",
			"ar-SA": "阿拉伯语",
		};
		return `${resolvedCode.split("-")[0]?.toUpperCase()} · ${names[resolvedCode] ?? getTargetLanguageLabel(resolvedCode)}`;
	};
	const reset = () => {
		setCustomFont(false);
		update({
			layoutMode: "scroll",
			gridRows: 9,
			gridLineMode: "continuous",
			maxCaptionRows: "auto",
			gridColumns: 1,
			gridLanguages: [],
			scrollDirection: "up",
			contentMode: "both",
			displayRows: "scroll",
			activeTargetLanguage: languages[0] ?? "",
			sourceFontSize: 14,
			targetFontSize: 14,
			nicknameMode: "unified",
			unifiedNickname: DEFAULT_CAPTION_VIEWER_SETTINGS.unifiedNickname,
			sourceColor: DEFAULT_CAPTION_VIEWER_SETTINGS.sourceColor,
			targetColor: DEFAULT_CAPTION_VIEWER_SETTINGS.targetColor,
			opacity: DEFAULT_CAPTION_VIEWER_SETTINGS.opacity,
		});
	};
	return (
		<div className="layout-settings">
			<button className="layout-reset" type="button" onClick={reset}>
				恢复默认配置
			</button>
			<fieldset className="layout-mode-row" aria-labelledby="layout-mode-label">
				<span id="layout-mode-label">布局模式</span>
				<div className="layout-segmented">
					<button
						type="button"
						aria-pressed={!grid}
						onClick={() =>
							update({ layoutMode: "scroll", displayRows: "scroll" })
						}
					>
						滚动
					</button>
					<button
						type="button"
						aria-pressed={grid}
						onClick={() => update({ layoutMode: "grid" })}
					>
						宫格
					</button>
				</div>
			</fieldset>
			{grid ? (
				<>
					<fieldset className="layout-direction">
						<legend>换行方式</legend>
						<div className="layout-radio-options">
							{(["continuous", "sentence"] as const).map((mode) => (
								<label key={mode}>
									<input
										type="radio"
										name="grid-line-mode"
										checked={(settings.gridLineMode ?? "continuous") === mode}
										onChange={() => update({ gridLineMode: mode })}
									/>
									{mode === "continuous" ? "连续滚动" : "自动断句换行"}
								</label>
							))}
						</div>
					</fieldset>
					<div className="layout-grid-dimensions">
						<NumberSetting
							label="行数"
							hint="1–10 行"
							value={rows}
							min={1}
							max={10}
							onChange={(gridRows) => update({ gridRows })}
						/>
						<NumberSetting
							label="列数"
							hint="1–3 列"
							value={columns}
							min={1}
							max={3}
							onChange={(gridColumns) => update({ gridColumns })}
						/>
					</div>
				</>
			) : (
				<>
					<fieldset
						className="layout-direction"
						aria-labelledby="layout-direction-label"
					>
						<span id="layout-direction-label">滚动方向</span>
						<div className="layout-radio-options">
							{(["up", "down"] as const).map((direction) => (
								<label key={direction}>
									<input
										type="radio"
										name="direction"
										checked={(settings.scrollDirection ?? "up") === direction}
										onChange={() => update({ scrollDirection: direction })}
									/>
									{direction === "up" ? "向上滚动" : "向下滚动"}
								</label>
							))}
						</div>
					</fieldset>
					<label>
						显示
						<select
							value={settings.contentMode}
							onChange={(e) =>
								update({
									contentMode: e.target
										.value as CaptionViewerSettings["contentMode"],
								})
							}
						>
							<option value="both">原文＋译文</option>
							<option value="source">仅原文</option>
							<option value="target">仅译文</option>
						</select>
					</label>
					<label>
						翻译语种
						<select
							value={settings.activeTargetLanguage}
							onChange={(e) => update({ activeTargetLanguage: e.target.value })}
						>
							{languages.map((language) => (
								<option key={language} value={language}>
									{language.split("-")[0]?.toUpperCase()} ·{" "}
									{getTargetLanguageLabel(language)}
								</option>
							))}
						</select>
					</label>
				</>
			)}
			<label>
				字号
				<select
					value={
						!customFont && [12, 14, 18].includes(settings.targetFontSize)
							? settings.targetFontSize
							: "custom"
					}
					onChange={(e) => {
						setCustomFont(e.target.value === "custom");
						if (e.target.value !== "custom")
							update({
								sourceFontSize: Number(e.target.value),
								targetFontSize: Number(e.target.value),
							});
					}}
				>
					<option value={12}>小</option>
					<option value={14}>中</option>
					<option value={18}>大</option>
					<option value="custom">自定义</option>
				</select>
			</label>
			{customFont ? (
				<NumberSetting
					label="自定义字号"
					hint="正整数，单位 px"
					value={settings.targetFontSize}
					min={1}
					onChange={(size) =>
						update({ sourceFontSize: size, targetFontSize: size })
					}
				/>
			) : null}
			<label>
				单字幕最多显示行数
				<select
					value={
						settings.maxCaptionRows === undefined ||
						settings.maxCaptionRows === "auto"
							? "auto"
							: "custom"
					}
					onChange={(event) =>
						update({
							maxCaptionRows: event.target.value === "auto" ? "auto" : 1,
						})
					}
				>
					<option value="auto">自适应</option>
					<option value="custom">自定义</option>
				</select>
			</label>
			{typeof settings.maxCaptionRows === "number" ? (
				<NumberSetting
					label="自定义字幕行数"
					hint="1–10 行"
					min={1}
					max={10}
					value={settings.maxCaptionRows}
					onChange={(maxCaptionRows) => update({ maxCaptionRows })}
				/>
			) : null}
			{!grid ? (
				<fieldset className="layout-nickname">
					<legend>用户昵称</legend>
					<div className="nickname-unified-row">
						<label>
							<input
								type="radio"
								name="nickname"
								checked={settings.nicknameMode !== "room"}
								onChange={() => update({ nicknameMode: "unified" })}
							/>
							统一昵称
						</label>
						<input
							aria-label="统一昵称"
							disabled={settings.nicknameMode === "room"}
							maxLength={50}
							value={nicknameDraft}
							onFocus={() => setEditingNickname(true)}
							onChange={(e) => setNicknameDraft(e.target.value)}
							onBlur={() => {
								const unifiedNickname = nicknameDraft.trim() || "声网";
								setEditingNickname(false);
								setNicknameDraft(unifiedNickname);
								if (unifiedNickname !== settings.unifiedNickname)
									update({ unifiedNickname });
							}}
							onKeyDown={(event) => {
								if (
									event.key === "Enter" &&
									!event.nativeEvent.isComposing &&
									event.nativeEvent.keyCode !== 229
								)
									event.currentTarget.blur();
							}}
						/>
					</div>
					<label>
						<input
							type="radio"
							name="nickname"
							checked={settings.nicknameMode === "room"}
							onChange={() => update({ nicknameMode: "room" })}
						/>
						房间内昵称
					</label>
					<p className="layout-help">
						选择房间内昵称后，使用每位用户在房间中配置的名称。
					</p>
				</fieldset>
			) : null}
			<fieldset className="layout-preview">
				<legend>
					<span>预览样式</span>
					<span>
						{grid
							? `${rows} 行 × ${columns} 列`
							: `单栏${settings.scrollDirection === "down" ? "向下" : "向上"}滚动`}
					</span>
				</legend>
				{grid ? (
					<div
						className="grid-preview"
						style={{
							gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
						}}
					>
						{Array.from({ length: rows * columns }, (_, index) => (
							<select
								// biome-ignore lint/suspicious/noArrayIndexKey: Fixed grid coordinates are stable slot identities.
								key={`choice-${index + 1}`}
								aria-label={`第 ${Math.floor(index / columns) + 1} 行第 ${(index % columns) + 1} 列语种`}
								value={resolveGridLanguage(
									settings.gridLanguages?.[index],
									options,
									index,
								)}
								onChange={(e) => {
									const next = Array.from({ length: rows * columns }, (_, i) =>
										resolveGridLanguage(
											settings.gridLanguages?.[i],
											options,
											i,
										),
									);
									next[index] = e.target.value;
									update({ gridLanguages: next });
								}}
							>
								{options.map((lang) => (
									<option key={lang} value={lang}>
										{gridLanguageLabel(lang)}
									</option>
								))}
							</select>
						))}
					</div>
				) : (
					<div
						className={`scroll-preview direction-${settings.scrollDirection ?? "up"}`}
						role="img"
						aria-label={`单栏${settings.scrollDirection === "down" ? "向下" : "向上"}滚动，${settings.contentMode === "source" ? "仅原文" : settings.contentMode === "target" ? "仅译文" : "原文和译文"}`}
					>
						<div className="preview-caption-stack" aria-hidden="true">
							{[
								{ id: "history-1", current: false },
								{ id: "history-2", current: false },
								{ id: "current", current: true },
							].map(({ id, current }) => (
								<div
									key={id}
									className={`preview-caption ${current ? "is-current" : "is-completed"}`}
								>
									<i className="preview-nickname" />
									{settings.contentMode !== "target" ? (
										<i className="preview-source" />
									) : null}
									{settings.contentMode !== "source" ? (
										<i className="preview-target" />
									) : null}
								</div>
							))}
						</div>
						<span className="preview-direction" aria-hidden="true">
							{settings.scrollDirection === "down" ? "↑" : "↓"}
						</span>
					</div>
				)}
			</fieldset>
		</div>
	);
}
