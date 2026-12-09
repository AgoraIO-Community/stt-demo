import { Settings } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { WindowControls } from "./window-controls";

type ConnectScreenProps = {
	platform: NodeJS.Platform;
	connecting?: boolean;
	errorMessage?: string;
	windowTitle: string;
	serverPort?: number;
	serverStatus: "waiting" | "connected" | "reconnecting";
	onConnect: (channelName: string) => void;
	onWindowMinimize: () => void;
	onWindowClose: () => void;
	onWindowMaximize?: () => void;
	onOpenSettings?: () => void;
};

export function ConnectScreen({
	platform,
	connecting = false,
	errorMessage,
	windowTitle,
	serverPort,
	serverStatus,
	onConnect,
	onWindowMinimize,
	onWindowClose,
	onWindowMaximize,
	onOpenSettings,
}: ConnectScreenProps) {
	const [channelName, setChannelName] = useState("");
	const channelInputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		channelInputRef.current?.focus();
	}, []);

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const trimmedChannelName = channelName.trim();
		if (connecting || !trimmedChannelName) {
			return;
		}
		onConnect(trimmedChannelName);
	};

	return (
		<main
			className={`connect-screen${platform === "win32" ? " is-windows" : ""}`}
		>
			<div className="connect-drag-region" data-window-drag-region>
				<span className="window-title">{windowTitle}</span>
			</div>
			<WindowControls
				platform={platform}
				onMinimize={onWindowMinimize}
				onClose={onWindowClose}
				onMaximize={onWindowMaximize}
			/>
			<div className="connect-display-controls">
				<button
					type="button"
					className="toolbar-menu-trigger"
					onClick={onOpenSettings}
					aria-label="设置"
				>
					<Settings size={18} aria-hidden="true" />
					<span className="control-label">设置</span>
				</button>
			</div>
			<section className="connect-panel" aria-labelledby="connect-title">
				<div className="connect-copy">
					<p className="connect-kicker">悬浮字幕插件</p>
					<h1 id="connect-title">连接房间</h1>
					<p className="connect-description">
						输入 Web 对话中的房间名即可同步字幕
					</p>
				</div>

				{errorMessage ? (
					<div className="connection-state-card" role="alert">
						<h2>连接失败</h2>
						<p>{errorMessage}</p>
					</div>
				) : null}
				<form className="connect-form" onSubmit={handleSubmit}>
					<label className="field-label" htmlFor="caption-channel-id">
						房间名
					</label>
					<input
						ref={channelInputRef}
						id="caption-channel-id"
						className="channel-input"
						type="text"
						value={channelName}
						disabled={connecting}
						onChange={(event) => setChannelName(event.target.value)}
						placeholder="例如 stt-demo-room"
					/>

					<button
						className="primary-button"
						type="submit"
						disabled={connecting || !channelName.trim()}
					>
						{connecting ? "连接中…" : "连接"}
					</button>
				</form>

				<div className="connection-details">
					<span className="connect-status" data-status={serverStatus}>
						<span className="status-dot" aria-hidden="true" />
						{serverStatus === "reconnecting"
							? "本地监听恢复中"
							: serverStatus === "connected"
								? "已检测到 Web 连接"
								: "等待 Web 端连接"}
					</span>
					<span className="connection-meta">
						{serverPort ? `localhost:${serverPort}` : "监听端口准备中"}
					</span>
				</div>
			</section>
		</main>
	);
}
