import { Check, Copy, RefreshCw, X } from "lucide-react";
import { type Ref, useState } from "react";

type CaptionViewerApi = {
	copyText: (text: string) => Promise<{ copied: boolean }>;
	checkForUpdates: () => Promise<{ available: boolean; message: string }>;
};

type AppInfo = {
	name: string;
	version: string;
	platform: NodeJS.Platform;
};

type SettingsMenuProps = {
	api?: CaptionViewerApi;
	appInfo: AppInfo;
	buildTime: string;
	channelName: string;
	onClose: () => void;
	rootRef?: Ref<HTMLDivElement>;
};

const getSystemRequirement = (platform: NodeJS.Platform) => {
	if (platform === "darwin") {
		return "macOS 12 Monterey 或更高版本";
	}
	if (platform === "win32") {
		return "Windows 10 64 位或更高版本";
	}
	return "macOS 12+ / Windows 10 64 位+";
};

const formatBuildTime = (buildTime: string) => {
	const date = new Date(buildTime);
	if (Number.isNaN(date.getTime())) {
		return buildTime;
	}

	return new Intl.DateTimeFormat("zh-CN", {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	}).format(date);
};

export function SettingsMenu({
	api,
	appInfo,
	buildTime,
	channelName,
	onClose,
	rootRef,
}: SettingsMenuProps) {
	const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
		"idle",
	);
	const [updateState, setUpdateState] = useState<
		"idle" | "checking" | "done" | "error"
	>("idle");
	const [updateMessage, setUpdateMessage] = useState("");

	const copyChannel = async () => {
		try {
			const result = await api?.copyText(channelName);
			setCopyState(result?.copied ? "copied" : "error");
		} catch {
			setCopyState("error");
		}
	};

	const checkForUpdates = async () => {
		setUpdateState("checking");
		setUpdateMessage("");
		try {
			const result = await api?.checkForUpdates();
			if (!result) {
				throw new Error("Update API unavailable");
			}
			setUpdateMessage(result.message);
			setUpdateState("done");
		} catch {
			setUpdateMessage("暂时无法检查更新，请稍后重试");
			setUpdateState("error");
		}
	};

	return (
		<div
			className="settings-popover"
			ref={rootRef}
			role="dialog"
			aria-label="插件设置"
		>
			<div className="settings-header">
				<strong>设置</strong>
				<button
					className="icon-button"
					type="button"
					onClick={onClose}
					aria-label="关闭设置"
				>
					<X aria-hidden="true" size={16} strokeWidth={2} />
				</button>
			</div>

			<div className="settings-row">
				<span>当前频道</span>
				<div className="settings-channel">
					<code>{channelName}</code>
					<button
						className="text-button"
						type="button"
						onClick={copyChannel}
						aria-label="复制频道"
					>
						{copyState === "copied" ? (
							<Check aria-hidden="true" size={13} />
						) : (
							<Copy aria-hidden="true" size={13} />
						)}
						{copyState === "copied"
							? "已复制"
							: copyState === "error"
								? "复制失败"
								: "复制"}
					</button>
				</div>
			</div>

			<div className="settings-row">
				<span>版本</span>
				<strong>{appInfo.version}</strong>
			</div>
			<div className="settings-row">
				<span>构建时间</span>
				<strong>{formatBuildTime(buildTime)}</strong>
			</div>
			<div className="settings-row settings-row-block">
				<span>系统要求</span>
				<strong>{getSystemRequirement(appInfo.platform)}</strong>
			</div>

			<button
				className="menu-action-button"
				type="button"
				onClick={checkForUpdates}
				disabled={updateState === "checking"}
			>
				<RefreshCw
					aria-hidden="true"
					size={14}
					className={updateState === "checking" ? "is-spinning" : undefined}
				/>
				{updateState === "checking" ? "检查中…" : "检查更新"}
			</button>
			<output
				className="settings-feedback"
				data-state={updateState}
				aria-live="polite"
			>
				{updateMessage}
			</output>
		</div>
	);
}
