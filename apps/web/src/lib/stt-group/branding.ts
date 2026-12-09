import type { ProductLocale } from "#/lib/i18n";

export const BRANDING_STORAGE_KEY = "stt-demo.brand-settings";
export const MAX_BRAND_NAME_LENGTH = 30;

export const BRAND_LOGO_SIZES = {
	webNav: 40,
	preview: 52,
	mobileNav: 32,
	mobileLogin: 64,
} as const;

export type BrandLogoAsset = {
	dataUrl: string;
	mimeType: string;
	name: string;
};

export type BrandSettings = {
	productName: string;
	logoAsset: BrandLogoAsset | null;
};

export const DEFAULT_BRAND_SETTINGS: BrandSettings = {
	productName: "STT & 同声传译",
	logoAsset: null,
};

const LEGACY_DEFAULT_BRAND_NAMES = ["声网实时转录翻译"] as const;

export const getDefaultBrandSettings = (
	locale: ProductLocale,
): BrandSettings =>
	locale === "zh-CN"
		? DEFAULT_BRAND_SETTINGS
		: {
				productName: "Agora Realtime Transcription and Translation",
				logoAsset: null,
			};

export const clampBrandName = (value: string) =>
	value.trim().slice(0, MAX_BRAND_NAME_LENGTH);

const normalizeBrandName = (value: string) => {
	const trimmed = value.trim();
	const isBuiltInName = [
		DEFAULT_BRAND_SETTINGS.productName,
		getDefaultBrandSettings("en-US").productName,
		...LEGACY_DEFAULT_BRAND_NAMES,
	].includes(trimmed);

	return isBuiltInName ? trimmed : clampBrandName(trimmed);
};

export const getBrandNameRemaining = (value: string) =>
	MAX_BRAND_NAME_LENGTH - clampBrandName(value).length;

export const createBrandSettings = (
	input: Partial<BrandSettings>,
	locale: ProductLocale = "zh-CN",
): BrandSettings => ({
	productName:
		input.productName !== undefined
			? normalizeBrandName(input.productName)
			: getDefaultBrandSettings(locale).productName,
	logoAsset: input.logoAsset ?? getDefaultBrandSettings(locale).logoAsset,
});

export const isSupportedLogoFile = (file: { type: string; name: string }) => {
	const lowerName = file.name.toLowerCase();
	return (
		file.type === "image/png" ||
		file.type === "image/jpeg" ||
		file.type === "image/svg+xml" ||
		lowerName.endsWith(".png") ||
		lowerName.endsWith(".jpg") ||
		lowerName.endsWith(".jpeg") ||
		lowerName.endsWith(".svg")
	);
};

export const readBrandSettings = (locale: ProductLocale = "zh-CN") => {
	const defaultSettings = getDefaultBrandSettings(locale);
	if (typeof window === "undefined") {
		return defaultSettings;
	}

	const raw = window.localStorage.getItem(BRANDING_STORAGE_KEY);
	if (!raw) {
		return defaultSettings;
	}

	try {
		const stored = createBrandSettings(
			JSON.parse(raw) as Partial<BrandSettings>,
			locale,
		);
		const usesRegionalDefaultName = [
			DEFAULT_BRAND_SETTINGS.productName,
			getDefaultBrandSettings("en-US").productName,
			...LEGACY_DEFAULT_BRAND_NAMES,
		].includes(stored.productName);

		return stored.logoAsset === null && usesRegionalDefaultName
			? defaultSettings
			: stored;
	} catch {
		return defaultSettings;
	}
};

export const writeBrandSettings = (settings: BrandSettings) => {
	if (typeof window === "undefined") {
		return;
	}
	window.localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(settings));
};
