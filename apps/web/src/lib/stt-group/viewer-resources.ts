export type ViewerResource = { id: "product" | "docs" | "sales"; url: string };
const safeUrl = (value: string | undefined, fallback: string) => {
	try {
		const url = new URL(value || fallback);
		return url.protocol === "https:" ? url.href : fallback;
	} catch {
		return fallback;
	}
};
export const VIEWER_RESOURCES: ViewerResource[] = [
	{
		id: "product",
		url: safeUrl(
			import.meta.env.VITE_STT_PRODUCT_URL,
			"https://www.shengwang.cn/speech-to-text/",
		),
	},
	{
		id: "docs",
		url: safeUrl(
			import.meta.env.VITE_STT_DOCS_URL,
			"https://doc.shengwang.cn/doc/speech-to-text/restful/landing-page",
		),
	},
	{
		id: "sales",
		url: safeUrl(
			import.meta.env.VITE_STT_SALES_URL,
			"https://www.shengwang.cn/contact-sales/",
		),
	},
];
export function trackViewerAction(
	action:
		| "promotion_open"
		| "promotion_close"
		| "promotion_restore"
		| "resource_click",
	resource?: string,
) {
	if (typeof window !== "undefined")
		window.dispatchEvent(
			new CustomEvent("stt:viewer-action", { detail: { action, resource } }),
		);
}
export const nativeLanguageName = (code: string) => {
	const language = code.split("-")[0] ?? code;
	const names: Record<string, string> = {
		en: "English",
		ja: "日本語",
		ko: "한국어",
		es: "Español",
		fr: "Français",
		de: "Deutsch",
		zh: "中文",
		ar: "العربية",
		pt: "Português",
		ru: "Русский",
		it: "Italiano",
	};
	return names[language] ?? code;
};
export const languageDirection = (code: string) =>
	/^(ar|he|fa|ur)(-|$)/i.test(code) ? ("rtl" as const) : ("ltr" as const);
