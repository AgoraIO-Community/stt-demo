import { useEffect, useRef, useState } from "react";

type DisconnectDialogProps = {
	onCancel: () => void;
	onConfirm: () => Promise<void>;
};

export function DisconnectDialog({
	onCancel,
	onConfirm,
}: DisconnectDialogProps) {
	const [isPending, setIsPending] = useState(false);
	const [hasError, setHasError] = useState(false);
	const confirmButtonRef = useRef<HTMLButtonElement | null>(null);

	useEffect(() => {
		confirmButtonRef.current?.focus();
	}, []);

	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !isPending) {
				onCancel();
			}
		};
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [isPending, onCancel]);

	const handleConfirm = async () => {
		setIsPending(true);
		setHasError(false);
		try {
			await onConfirm();
		} catch {
			setHasError(true);
			setIsPending(false);
		}
	};

	return (
		<div className="disconnect-dialog-layer">
			<button
				className="disconnect-dialog-backdrop"
				data-testid="disconnect-dialog-backdrop"
				type="button"
				aria-label="取消断开"
				onClick={onCancel}
				disabled={isPending}
			/>
			<div
				className="disconnect-dialog"
				role="alertdialog"
				aria-labelledby="disconnect-dialog-title"
				aria-describedby="disconnect-dialog-description"
				aria-busy={isPending}
			>
				<strong id="disconnect-dialog-title">断开当前频道？</strong>
				<p id="disconnect-dialog-description">断开当前频道并返回连接页面？</p>
				<div className="disconnect-dialog-actions">
					<button
						className="dialog-button"
						type="button"
						onClick={onCancel}
						disabled={isPending}
					>
						取消
					</button>
					<button
						ref={confirmButtonRef}
						className="dialog-button dialog-button-danger"
						type="button"
						onClick={handleConfirm}
						disabled={isPending}
					>
						{isPending ? "断开中…" : "断开连接"}
					</button>
				</div>
				<div className="disconnect-dialog-feedback" aria-live="polite">
					{hasError ? "断开失败，请重试" : null}
				</div>
			</div>
		</div>
	);
}
