import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CONFIG_MAX_BYTES, parseConfig } from "./config-file";
export function ConfigMenu() {
	const [open, setOpen] = useState(false);
	const [message, setMessage] = useState("");
	const [busy, setBusy] = useState(false);
	const fileRef = useRef<HTMLInputElement>(null);
	useEffect(() => {
		if (!message) return;
		const timer = setTimeout(() => setMessage(""), 6000);
		return () => clearTimeout(timer);
	}, [message]);
	const download = async () => {
		setBusy(true);
		try {
			if (!window.captionViewer) throw new Error("桌面配置服务不可用");
			setMessage("");
			const result = await window.captionViewer.exportConfig();
			if (result.canceled) return;
			setOpen(false);
			setMessage(`配置已保存至：${result.filePath}`);
		} catch (error) {
			setMessage(error instanceof Error ? error.message : "导出失败");
		} finally {
			setBusy(false);
		}
	};
	return (
		<div className="config-menu">
			<button
				type="button"
				title="导入或导出配置"
				aria-label="导入或导出配置"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				<Download size={16} />
			</button>
			{open ? (
				<div className="config-menu-items">
					<button type="button" disabled={busy} onClick={download}>
						导出配置文件
					</button>
					<button
						type="button"
						disabled={busy}
						onClick={() => fileRef.current?.click()}
					>
						导入配置文件
					</button>
				</div>
			) : null}
			<input
				ref={fileRef}
				type="file"
				accept="application/json,.json"
				hidden
				onChange={async (event) => {
					const file = event.target.files?.[0];
					event.target.value = "";
					if (!file) return;
					setBusy(true);
					try {
						if (file.size > CONFIG_MAX_BYTES)
							throw new Error("配置文件不能超过 4 MB");
						const text = await file.text();
						parseConfig(text);
						if (!window.captionViewer) throw new Error("桌面配置服务不可用");
						await window.captionViewer.importConfig(text);
						setOpen(false);
						setMessage("配置已导入");
					} catch (error) {
						setMessage(
							error instanceof Error ? error.message : "导入失败，原配置未改变",
						);
					} finally {
						setBusy(false);
					}
				}}
			/>
			{message ? (
				<output className="config-feedback" aria-live="polite">
					{message}
				</output>
			) : null}
		</div>
	);
}
