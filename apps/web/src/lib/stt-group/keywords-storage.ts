import { validateKeywordsValue } from "./keywords";

export const STT_KEYWORDS_STORAGE_KEY = "stt-demo.asr-keywords-v1";

export const readKeywordsOverride = (): string[] | undefined => {
	if (typeof window === "undefined") return undefined;
	try {
		const raw = window.localStorage.getItem(STT_KEYWORDS_STORAGE_KEY);
		if (!raw) return undefined;
		const snapshot = JSON.parse(raw) as {
			version?: unknown;
			keywords?: unknown;
		};
		if (snapshot.version !== 1) return undefined;
		const validation = validateKeywordsValue(snapshot.keywords);
		return validation.ok ? validation.keywords : undefined;
	} catch {
		return undefined;
	}
};

export const writeKeywordsOverride = (keywords: string[]) => {
	if (typeof window === "undefined") return false;
	try {
		window.localStorage.setItem(
			STT_KEYWORDS_STORAGE_KEY,
			JSON.stringify({ version: 1, keywords }),
		);
		return true;
	} catch {
		return false;
	}
};
