import { useEffect, useState } from "react";
import type { CaptionViewerSettings } from "./caption-store";
import { ConfigMenu } from "./config-menu";
import { LayoutSettings } from "./layout-settings";
import { parseQrSettings } from "./qr-settings";
import { QrSettingsPanel } from "./qr-settings-panel";
import { DEFAULT_CAPTION_VIEWER_SETTINGS } from "./viewer-settings";

export function SettingsPanelApp() {
	const [state, setState] = useState<{
		settings: CaptionViewerSettings;
		languages: string[];
		sources?: string[];
	}>({ settings: DEFAULT_CAPTION_VIEWER_SETTINGS, languages: [] });
	const [tab, setTab] = useState<"layout" | "qr">("layout");
	useEffect(() => {
		void window.captionViewer?.getSettings().then((value) => {
			if (value) setState(value);
		});
		const unsubscribe = window.captionViewer?.onSettingsChange(setState);
		const handleEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") void window.captionViewer?.closeSettings();
		};
		window.addEventListener("keydown", handleEscape);
		return () => {
			unsubscribe?.();
			window.removeEventListener("keydown", handleEscape);
		};
	}, []);
	const handleTabKey = (
		event: import("react").KeyboardEvent<HTMLButtonElement>,
	) => {
		if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
		event.preventDefault();
		const next =
			event.key === "Home"
				? "layout"
				: event.key === "End"
					? "qr"
					: tab === "layout"
						? "qr"
						: "layout";
		setTab(next);
		document.getElementById(`${next}-tab`)?.focus();
	};
	const change = (settings: CaptionViewerSettings) => {
		const next = { ...state, settings };
		setState(next);
		void window.captionViewer?.updateSettings(next);
	};
	return (
		<main className="external-settings">
			<header className="settings-panel-header">
				<div role="tablist" aria-label="字幕设置">
					<button
						type="button"
						role="tab"
						id="layout-tab"
						aria-controls="settings-content"
						tabIndex={tab === "layout" ? 0 : -1}
						onKeyDown={handleTabKey}
						aria-selected={tab === "layout"}
						onClick={() => setTab("layout")}
					>
						布局设置
					</button>
					<button
						type="button"
						role="tab"
						id="qr-tab"
						aria-controls="settings-content"
						tabIndex={tab === "qr" ? 0 : -1}
						onKeyDown={handleTabKey}
						aria-selected={tab === "qr"}
						onClick={() => setTab("qr")}
					>
						二维码设置
					</button>
				</div>
				<ConfigMenu />
				<button
					type="button"
					aria-label="关闭设置"
					onClick={() => void window.captionViewer?.closeSettings()}
				>
					×
				</button>
			</header>
			<div
				className="settings-panel-body"
				id="settings-content"
				role="tabpanel"
				aria-labelledby={`${tab}-tab`}
			>
				{tab === "layout" ? (
					<LayoutSettings
						settings={state.settings}
						languages={state.languages}
						sourceLanguages={state.sources}
						onChange={change}
					/>
				) : (
					<QrSettingsPanel
						settings={parseQrSettings(state.settings.qr)}
						captionOpacity={state.settings.opacity}
						onCaptionOpacityChange={(opacity) =>
							change({ ...state.settings, opacity })
						}
						onChange={(qr) => change({ ...state.settings, qr })}
					/>
				)}
			</div>
		</main>
	);
}
