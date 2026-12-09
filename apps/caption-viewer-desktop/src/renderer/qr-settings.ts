export type QrTitle = {
	text: string;
	fontSize: number;
	color: string;
	bold: boolean;
	italic: boolean;
};
export type QrSettings = {
	visible: boolean;
	position: "left" | "right" | "top";
	width: number;
	height: number;
	opacity: number;
	logo: string | null;
	titles: QrTitle[];
};
export const DEFAULT_QR_SETTINGS: QrSettings = {
	visible: true,
	position: "right",
	width: 300,
	height: 240,
	opacity: 100,
	logo: null,
	titles: [
		"声网实时转录翻译",
		"Real-time translation",
		"扫码使用手机观看字幕",
		"Scan QR for phone subtitles",
	].map((text, i) => ({
		text,
		fontSize: [24, 18, 14, 14][i] ?? 14,
		color: "#edf5ff",
		bold: i < 2,
		italic: false,
	})),
};
export const QR_MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const isHexColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
const bound = (value: unknown, min: number, max: number, fallback: number) =>
	typeof value === "number" && Number.isFinite(value)
		? Math.max(min, Math.min(max, Math.round(value)))
		: fallback;
export function parseQrSettings(value: unknown): QrSettings {
	if (!value || typeof value !== "object")
		return structuredClone(DEFAULT_QR_SETTINGS);
	const v = value as Partial<QrSettings>;
	return {
		visible: typeof v.visible === "boolean" ? v.visible : true,
		position:
			v.position === "left" || v.position === "top" ? v.position : "right",
		width: bound(v.width, 160, 1000, 300),
		height: bound(v.height, 120, 800, 240),
		opacity: Math.round(bound(v.opacity, 0, 100, 100) / 10) * 10,
		logo:
			typeof v.logo === "string" &&
			v.logo.length <= QR_MAX_IMAGE_BYTES * 1.4 &&
			/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v.logo)
				? v.logo
				: null,
		titles: DEFAULT_QR_SETTINGS.titles.map((fallback, index) => {
			const title = Array.isArray(v.titles) ? v.titles[index] : undefined;
			return {
				text:
					typeof title?.text === "string"
						? title.text.slice(0, 200)
						: fallback.text,
				fontSize: bound(title?.fontSize, 10, 48, fallback.fontSize),
				color:
					typeof title?.color === "string" && isHexColor(title.color)
						? title.color
						: fallback.color,
				bold: typeof title?.bold === "boolean" ? title.bold : fallback.bold,
				italic:
					typeof title?.italic === "boolean" ? title.italic : fallback.italic,
			};
		}),
	};
}
export function isUsableViewerLink(
	link: { url: string; expiresAt: number } | undefined,
	now: number,
): boolean {
	if (!link) return false;
	try {
		const url = new URL(link.url);
		return (
			["https:", "http:"].includes(url.protocol) &&
			url.pathname === "/mobile" &&
			(!url.searchParams.has("viewerToken") ||
				(Boolean(url.searchParams.get("viewerToken")) &&
					Number.isFinite(link.expiresAt) &&
					link.expiresAt > now)) &&
			!url.username &&
			!url.password
		);
	} catch {
		return false;
	}
}
