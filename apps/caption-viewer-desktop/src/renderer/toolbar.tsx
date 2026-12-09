import {
	Captions,
	Languages,
	LogOut,
	Maximize,
	Palette,
	Pin,
	Rows3,
	Settings,
} from "lucide-react";
import type {
	PluginContentMode,
	PluginDisplayRows,
} from "../protocol/plugin-protocol";
import type { CaptionViewerSettings } from "./caption-store";
import { CaptionStyleMenu } from "./caption-style-menu";
import { SelectMenu, type SelectMenuOption } from "./select-menu";
import { CAPTION_VIEWER_SKINS, type CaptionViewerSkinId } from "./skins";

export type ToolbarOverlay =
	| "language"
	| "style"
	| "rows"
	| "content"
	| "opacity"
	| "skin"
	| "settings";

type ToolbarProps = {
	compact?: boolean;
	onFullscreen?: () => void;
	settings: CaptionViewerSettings;
	targetLanguages: string[];
	isPinned: boolean;
	openOverlay: ToolbarOverlay | null;
	onSettingsChange: (settings: CaptionViewerSettings) => void;
	onPinChange: (enabled: boolean) => void;
	onOpenOverlayChange: (overlay: ToolbarOverlay | null) => void;
	onDisconnectRequest: () => void;
};

const DISPLAY_ROW_OPTIONS: SelectMenuOption<PluginDisplayRows>[] = [
	{ value: 1, label: "1 行" },
	{ value: 2, label: "2 行" },
	{ value: 3, label: "3 行" },
	{ value: "scroll", label: "滚动" },
];

const CONTENT_MODE_OPTIONS: SelectMenuOption<PluginContentMode>[] = [
	{ value: "source", label: "仅原文" },
	{ value: "target", label: "仅译文" },
	{ value: "both", label: "原文+译文" },
];

const LANGUAGE_NAMES: Record<string, string> = {
	en: "英文",
	ja: "日文",
	ko: "韩文",
	es: "西班牙文",
	fr: "法文",
	de: "德文",
	pt: "葡萄牙文",
	ar: "阿拉伯文",
	ru: "俄文",
	zh: "中文",
	it: "意大利文",
};

export const getTargetLanguageLabel = (language: string) =>
	LANGUAGE_NAMES[language.split("-")[0] ?? ""] ?? language;

export function Toolbar({
	compact = false,
	onFullscreen,
	settings,
	targetLanguages,
	isPinned,
	openOverlay,
	onSettingsChange,
	onPinChange,
	onOpenOverlayChange,
	onDisconnectRequest,
}: ToolbarProps) {
	const updateSettings = (nextSettings: Partial<CaptionViewerSettings>) => {
		onSettingsChange({ ...settings, ...nextSettings });
	};
	const menuState = (overlay: ToolbarOverlay) => ({
		open: openOverlay === overlay,
		onOpenChange: (open: boolean) => onOpenOverlayChange(open ? overlay : null),
	});
	const languageOptions = targetLanguages.map((language) => ({
		value: language,
		label: getTargetLanguageLabel(language),
	}));

	if (compact)
		return (
			<nav
				className="caption-toolbar caption-toolbar-compact"
				aria-label="字幕工具栏"
			>
				<button
					className="icon-button"
					type="button"
					title="断开并返回"
					aria-label="断开并返回"
					onClick={onDisconnectRequest}
				>
					<LogOut size={17} />
				</button>
				<button
					className="icon-button"
					type="button"
					title="全屏 / 退出全屏"
					aria-label="全屏 / 退出全屏"
					onClick={onFullscreen}
				>
					<Maximize size={17} />
				</button>
			</nav>
		);

	return (
		<nav className="caption-toolbar" aria-label="字幕工具栏">
			<div className="toolbar-scroll-area">
				<SelectMenu
					label="翻译语种"
					value={settings.activeTargetLanguage}
					options={languageOptions}
					icon={Languages}
					{...menuState("language")}
					onChange={(activeTargetLanguage) =>
						updateSettings({ activeTargetLanguage })
					}
				/>
				<CaptionStyleMenu
					settings={settings}
					{...menuState("style")}
					onChange={onSettingsChange}
				/>
				<SelectMenu
					label="显示行数"
					value={settings.displayRows}
					options={DISPLAY_ROW_OPTIONS}
					icon={Rows3}
					{...menuState("rows")}
					onChange={(displayRows) => updateSettings({ displayRows })}
				/>
				<SelectMenu
					label="显示内容"
					value={settings.contentMode}
					options={CONTENT_MODE_OPTIONS}
					icon={Captions}
					{...menuState("content")}
					onChange={(contentMode) => updateSettings({ contentMode })}
				/>
			</div>

			<div className="toolbar-actions">
				<button
					className="icon-button"
					type="button"
					aria-label={isPinned ? "取消置顶" : "窗口置顶"}
					aria-pressed={isPinned}
					onClick={() => onPinChange(!isPinned)}
					title={isPinned ? "取消置顶" : "窗口置顶"}
				>
					<Pin aria-hidden="true" size={17} strokeWidth={1.9} />
				</button>
				<SelectMenu
					label="皮肤"
					value={settings.skin}
					options={CAPTION_VIEWER_SKINS.map((skin) => ({
						value: skin.id as CaptionViewerSkinId,
						label: skin.label,
					}))}
					icon={Palette}
					{...menuState("skin")}
					onChange={(skin) => updateSettings({ skin })}
				/>
				<button
					className="icon-button"
					type="button"
					aria-label="断开并返回"
					onClick={onDisconnectRequest}
					title="断开并返回"
				>
					<LogOut aria-hidden="true" size={17} strokeWidth={1.9} />
				</button>
				<button
					className="icon-button"
					type="button"
					aria-label="打开设置"
					aria-haspopup="dialog"
					aria-expanded={openOverlay === "settings"}
					aria-pressed={openOverlay === "settings"}
					onClick={() =>
						onOpenOverlayChange(openOverlay === "settings" ? null : "settings")
					}
					title="设置"
				>
					<Settings aria-hidden="true" size={17} strokeWidth={1.9} />
				</button>
			</div>
		</nav>
	);
}

export function ViewerActions({
	isPinned,
	settingsOpen,
	onPinChange,
	onSettingsToggle,
}: {
	isPinned: boolean;
	settingsOpen: boolean;
	onPinChange: (enabled: boolean) => void;
	onSettingsToggle: () => void;
}) {
	return (
		<nav className="viewer-actions" aria-label="窗口操作" data-window-no-drag>
			<button
				type="button"
				className="toolbar-menu-trigger"
				aria-label={isPinned ? "取消置顶" : "窗口置顶"}
				aria-pressed={isPinned}
				onClick={() => onPinChange(!isPinned)}
			>
				<Pin size={15} aria-hidden="true" />
				<span>置顶</span>
			</button>
			<button
				type="button"
				className="toolbar-menu-trigger"
				aria-label="打开设置"
				aria-expanded={settingsOpen}
				onClick={onSettingsToggle}
			>
				<Settings size={15} aria-hidden="true" />
				<span>设置</span>
			</button>
		</nav>
	);
}
