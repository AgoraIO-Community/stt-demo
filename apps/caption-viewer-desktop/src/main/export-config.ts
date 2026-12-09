import { writeFile } from "node:fs/promises";
import path from "node:path";
import { app, type BrowserWindow, dialog } from "electron";

export async function exportViewerConfig(
	content: string,
	parent: BrowserWindow,
) {
	const result = await dialog.showSaveDialog(parent, {
		title: "导出字幕插件配置",
		defaultPath: path.join(app.getPath("documents"), "字幕插件配置.json"),
		filters: [{ name: "JSON 配置文件", extensions: ["json"] }],
		properties: ["createDirectory", "showOverwriteConfirmation"],
	});
	if (result.canceled || !result.filePath) return { canceled: true } as const;
	try {
		await writeFile(result.filePath, content, "utf8");
	} catch {
		throw new Error("保存失败，请检查目标文件夹是否可写后重试");
	}
	return { canceled: false, filePath: result.filePath } as const;
}
