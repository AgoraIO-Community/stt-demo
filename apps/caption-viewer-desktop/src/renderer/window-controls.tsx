import { Minus, Square, X } from "lucide-react";

type WindowControlsProps = {
	platform: NodeJS.Platform;
	onMinimize: () => void;
	onClose: () => void;
	onMaximize?: () => void;
};

export function WindowControls({
	platform,
	onMinimize,
	onClose,
	onMaximize,
}: WindowControlsProps) {
	if (platform !== "win32") {
		return null;
	}

	return (
		<div className="window-controls" data-window-no-drag>
			<button
				className="window-control-button"
				type="button"
				title="最小化"
				aria-label="最小化"
				onClick={onMinimize}
			>
				<Minus aria-hidden="true" />
			</button>
			<button
				className="window-control-button"
				type="button"
				title="最大化 / 还原"
				aria-label="最大化 / 还原"
				onClick={onMaximize}
			>
				<Square aria-hidden="true" />
			</button>
			<button
				className="window-control-button window-close-button"
				type="button"
				title="关闭"
				aria-label="关闭"
				onClick={onClose}
			>
				<X aria-hidden="true" />
			</button>
		</div>
	);
}
