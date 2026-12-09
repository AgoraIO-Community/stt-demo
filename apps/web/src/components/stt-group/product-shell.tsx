import {
	Captions,
	ChevronDown,
	Copy,
	Info,
	Languages,
	LogOut,
	Palette,
	PanelRight,
	QrCode,
	Settings2,
} from "lucide-react";
import * as React from "react";
import shengwangLogoUrl from "#/assets/agora-logo.svg";
import agoraLogoUrl from "#/assets/agora-wordmark.svg";
import { useDismissibleLayer } from "#/hooks/use-dismissible-layer";
import { useLocale, useT } from "#/lib/i18n";
import { LocaleSwitchMenu } from "./locale-switch-menu";

export type ProductShellProps = {
	brandName: string;
	brandLogoUrl: string | null;
	displayName: string;
	avatarLabel: string;
	avatarTitle: string;
	avatarDisplayText: string;
	channelName: string;
	uid?: string;
	agentId?: string;
	roomJoined: boolean;
	sttRunning: boolean;
	countdownText: string;
	sidePanelVisible: boolean;
	onBack?: () => void;
	onSidePanelToggle: () => void;
	onLogout: () => void;
	onOpenPlugin: () => void;
	onOpenQr: () => void;
	onOpenPreset?: () => void;
	onOpenSkinSettings?: () => void;
	stage: React.ReactNode;
	side: React.ReactNode;
	dock: React.ReactNode;
	overlays: React.ReactNode;
};

export function ProductShell({
	brandName,
	brandLogoUrl,
	displayName,
	avatarLabel,
	avatarTitle,
	avatarDisplayText,
	channelName,
	uid = "",
	agentId,
	roomJoined,
	sttRunning,
	countdownText,
	sidePanelVisible,
	onBack,
	onSidePanelToggle,
	onLogout,
	onOpenPlugin,
	onOpenQr,
	onOpenPreset,
	onOpenSkinSettings,
	stage,
	side,
	dock,
	overlays,
}: ProductShellProps) {
	const { locale } = useLocale();
	const shouldAlignAgoraWordmark = !brandLogoUrl && locale === "en-US";
	void displayName;
	void avatarLabel;
	void onOpenSkinSettings;
	const [accessOpen, setAccessOpen] = React.useState(false);
	const [avatarOpen, setAvatarOpen] = React.useState(false);
	const [sessionInfoOpen, setSessionInfoOpen] = React.useState(false);
	const [localeOpen, setLocaleOpen] = React.useState(false);
	const t = useT();
	const sessionInfoPopoverRef = useDismissibleLayer({
		open: sessionInfoOpen,
		onDismiss: () => setSessionInfoOpen(false),
	});
	const avatarPopoverRef = useDismissibleLayer({
		open: avatarOpen,
		onDismiss: () => setAvatarOpen(false),
	});
	const sessionInfoRows = [
		{ key: "room", label: t("appShell.roomName"), value: channelName },
		{ key: "uid", label: t("appShell.uid"), value: uid },
		{
			key: "agentId",
			label: t("appShell.agentId"),
			value: agentId || t("appShell.agentIdPending"),
		},
	];

	const openAccess = (callback: () => void) => {
		setAccessOpen(false);
		callback();
	};

	const handleAccessToggle = () => {
		setAvatarOpen(false);
		setSessionInfoOpen(false);
		setLocaleOpen(false);
		setAccessOpen((current) => !current);
	};

	const handleAvatarToggle = () => {
		setAccessOpen(false);
		setSessionInfoOpen(false);
		setLocaleOpen(false);
		setAvatarOpen((current) => !current);
	};

	const handleSessionInfoToggle = () => {
		setAccessOpen(false);
		setAvatarOpen(false);
		setLocaleOpen(false);
		setSessionInfoOpen((current) => !current);
	};

	const sessionInfoControl = (
		<div
			className="pop-anchor brand-room-info-anchor"
			ref={sessionInfoPopoverRef}
		>
			<button
				className="copy-btn brand-room-info-btn"
				type="button"
				aria-label={t("appShell.sessionInfo")}
				aria-haspopup="menu"
				aria-expanded={sessionInfoOpen}
				onClick={handleSessionInfoToggle}
			>
				<Info size={11} />
			</button>
			{sessionInfoOpen ? (
				<div
					className="pop brand-room-info-pop"
					role="menu"
					aria-label={t("appShell.sessionInfo")}
				>
					{sessionInfoRows.map((row) => (
						<div className="session-info-row" key={row.key}>
							<span>{row.label}</span>
							<strong>{row.value}</strong>
							<button
								className="session-info-copy"
								type="button"
								aria-label={t("appShell.copySessionInfoValue", {
									label: row.label,
								})}
								onClick={() => void navigator.clipboard?.writeText(row.value)}
							>
								<Copy size={12} />
							</button>
						</div>
					))}
				</div>
			) : null}
		</div>
	);

	return (
		<main className="stt-product-page">
			<div className="bg-fx" aria-hidden="true">
				<div className="bg-vignette" />
				<div className="bg-grid" />
				<div className="bg-glow bg-glow--brand" />
				<div className="bg-glow bg-glow--cyan" />
			</div>

			<section
				className="product"
				id="pageProduct"
				data-session={roomJoined ? "true" : "false"}
			>
				<header
					className="topbar glass stt-top-status"
					data-migrated-component="TopStatusBar"
				>
					<div className="tb-left stt-top-status__brand">
						{!roomJoined && onBack ? (
							<button
								className="tool-btn icon-only prestart-back-btn"
								type="button"
								aria-label={t("appShell.backHome")}
								onClick={onBack}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									aria-hidden="true"
								>
									<path
										d="m12 19-7-7 7-7"
										stroke="currentColor"
										strokeWidth="1.8"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
									<path
										d="M19 12H5"
										stroke="currentColor"
										strokeWidth="1.8"
										strokeLinecap="round"
										strokeLinejoin="round"
									/>
								</svg>
							</button>
						) : null}
						<div className="brand tight">
							<span className="brand-mark">
								<img
									src={
										brandLogoUrl ??
										(locale === "zh-CN" ? shengwangLogoUrl : agoraLogoUrl)
									}
									alt=""
									className={
										brandLogoUrl
											? "brand-logo"
											: `brand-logo brand-logo--default${
													shouldAlignAgoraWordmark ? " brand-logo--agora" : ""
												}`
									}
								/>
							</span>
							<div className="brand-stack">
								<div className="brand-stack-heading">
									<strong>{brandName}</strong>
								</div>
								<div
									className={
										roomJoined ? "brand-room mono" : "brand-room mono hidden"
									}
								>
									<span>{channelName}</span>
									<button
										className="copy-btn"
										type="button"
										aria-label={t("appShell.copyRoomId")}
										onClick={() =>
											void navigator.clipboard?.writeText(channelName)
										}
									>
										<Copy size={11} />
									</button>
									{!roomJoined ? sessionInfoControl : null}
								</div>
							</div>
						</div>
					</div>

					<div className="tb-right stt-top-status__tools">
						{roomJoined ? (
							<div className="status-pill stt-top-status__status">
								<span className={sttRunning ? "dot-live" : "dot-live muted"} />
								<span>
									{sttRunning
										? t("appShell.freeTrial")
										: t("appShell.waitingForCaptions")}
								</span>
								<span className="tb-divider" />
								<span className="mono">{countdownText}</span>
							</div>
						) : null}

						<div className={roomJoined ? "pop-anchor" : "pop-anchor hidden"}>
							<button
								className="tool-btn stt-arrow-button stt-top-status__plugin"
								type="button"
								aria-haspopup="menu"
								aria-expanded={accessOpen}
								onClick={handleAccessToggle}
							>
								<QrCode size={14} />
								<span>{t("appShell.scanCaptions")}</span>
								<ChevronDown size={12} />
							</button>
							{accessOpen ? (
								<div className="pop stt-caption-access-menu" role="menu">
									<button
										className="pop-item"
										type="button"
										role="menuitem"
										onClick={() => openAccess(onOpenPlugin)}
									>
										<span className="pop-item-main">
											<Captions size={14} />
											<span>{t("appShell.floatingCaptionsPlugin")}</span>
										</span>
										<span className="pop-meta">.app · .exe</span>
									</button>
									<button
										className="pop-item"
										type="button"
										role="menuitem"
										onClick={() => openAccess(onOpenQr)}
									>
										<span className="pop-item-main">
											<QrCode size={14} />
											<span>{t("appShell.scanToViewCaptions")}</span>
										</span>
										<span className="pop-meta">{t("appShell.mobileMeta")}</span>
									</button>
								</div>
							) : null}
						</div>

						<LocaleSwitchMenu
							buttonClassName="stt-topbar-locale-btn stt-top-status__square-button"
							menuClassName="stt-topbar-locale-pop"
							optionClassName="stt-topbar-locale-option"
							checkClassName="stt-topbar-locale-check"
							optionContentClassName="stt-topbar-locale-option-label"
							menuRole="listbox"
							open={localeOpen}
							onOpenChange={(nextOpen) => {
								if (nextOpen) {
									setAccessOpen(false);
									setAvatarOpen(false);
									setSessionInfoOpen(false);
								}
								setLocaleOpen(nextOpen);
							}}
							icon={<Languages size={16} strokeWidth={1.9} />}
						/>

						<div className="pop-anchor" ref={avatarPopoverRef}>
							<button
								className="avatar-btn stt-top-status__avatar"
								type="button"
								aria-haspopup="menu"
								aria-expanded={avatarOpen}
								title={avatarTitle}
								onClick={handleAvatarToggle}
							>
								{avatarDisplayText}
							</button>
							{avatarOpen ? (
								<div className="pop right stt-avatar-menu" role="menu">
									{onOpenPreset && (
										<button
											className="pop-item"
											type="button"
											role="menuitem"
											onClick={() => {
												setAvatarOpen(false);
												onOpenPreset();
											}}
										>
											<span className="pop-item-main">
												<Settings2 size={14} />
												<span>{t("appShell.preset")}</span>
											</span>
										</button>
									)}
									<button
										className="pop-item"
										type="button"
										role="menuitem"
										onClick={() => {
											setAvatarOpen(false);
											onOpenPlugin();
										}}
									>
										<span className="pop-item-main">
											<QrCode size={14} />
											<span>{t("appShell.floatingCaptionsPlugin")}</span>
										</span>
									</button>
									<button
										className="pop-item"
										type="button"
										role="menuitem"
										onClick={() => {
											setAvatarOpen(false);
											onOpenSkinSettings?.();
										}}
									>
										<span className="pop-item-main">
											<Palette size={14} />
											<span>{t("appShell.skinSettings")}</span>
										</span>
									</button>
									<button
										className="pop-item"
										type="button"
										role="menuitem"
										onClick={onLogout}
									>
										<span className="pop-item-main">
											<LogOut size={14} />
											<span>{t("appShell.logout")}</span>
										</span>
									</button>
								</div>
							) : null}
						</div>
					</div>
				</header>

				<div className={sidePanelVisible ? "layout" : "layout panel-hidden"}>
					<section className="stage-area">
						{roomJoined ? (
							<div className="stage-room-info">{sessionInfoControl}</div>
						) : null}
						{stage}
						{dock}
					</section>
					<aside
						className="side-area"
						aria-hidden={!sidePanelVisible}
						inert={!sidePanelVisible}
					>
						{sidePanelVisible ? (
							<div className="sidebar-collapse">
								<button
									className={
										roomJoined
											? "tool-btn icon-only stt-top-status__square-button"
											: "tool-btn icon-only stt-top-status__square-button hidden"
									}
									type="button"
									aria-label={
										sidePanelVisible
											? t("appShell.hideSidebar")
											: t("appShell.showSidebar")
									}
									onClick={onSidePanelToggle}
								>
									<PanelRight size={16} />
								</button>
							</div>
						) : null}
						{side}
					</aside>
					{!sidePanelVisible ? (
						<div className="sidebar-expand">
							<button
								className={
									roomJoined
										? "tool-btn icon-only stt-top-status__square-button"
										: "tool-btn icon-only stt-top-status__square-button hidden"
								}
								type="button"
								aria-label={
									sidePanelVisible
										? t("appShell.hideSidebar")
										: t("appShell.showSidebar")
								}
								onClick={onSidePanelToggle}
							>
								<PanelRight size={16} />
							</button>
						</div>
					) : null}
				</div>
			</section>

			{overlays}
		</main>
	);
}
