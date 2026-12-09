export type LanguageCode = string;
export type RecognitionMode = "single" | "multi" | "auto";

export const AUTO_LANGUAGE_TOKEN = "auto";

export type LanguageOption = {
	value: LanguageCode;
	label: string;
	fullLabel: string;
};

export const SUPPORTED_LANGUAGES = [
	{ value: "af-ZA", label: "Afrikaans", fullLabel: "Afrikaans · af-ZA" },
	{ value: "am-ET", label: "Amharic", fullLabel: "Amharic · am-ET" },
	{
		value: "ar-AE",
		label: "Arabic (United Arab Emirates)",
		fullLabel: "Arabic (United Arab Emirates) · ar-AE",
	},
	{
		value: "ar-BH",
		label: "Arabic (Bahrain)",
		fullLabel: "Arabic (Bahrain) · ar-BH",
	},
	{
		value: "ar-DZ",
		label: "Arabic (Algeria)",
		fullLabel: "Arabic (Algeria) · ar-DZ",
	},
	{
		value: "ar-EG",
		label: "Arabic (Egypt)",
		fullLabel: "Arabic (Egypt) · ar-EG",
	},
	{
		value: "ar-IL",
		label: "Arabic (Israel)",
		fullLabel: "Arabic (Israel) · ar-IL",
	},
	{
		value: "ar-IQ",
		label: "Arabic (Iraq)",
		fullLabel: "Arabic (Iraq) · ar-IQ",
	},
	{
		value: "ar-JO",
		label: "Arabic (Jordan)",
		fullLabel: "Arabic (Jordan) · ar-JO",
	},
	{
		value: "ar-KW",
		label: "Arabic (Kuwait)",
		fullLabel: "Arabic (Kuwait) · ar-KW",
	},
	{
		value: "ar-LB",
		label: "Arabic (Lebanon)",
		fullLabel: "Arabic (Lebanon) · ar-LB",
	},
	{
		value: "ar-LY",
		label: "Arabic (Libya)",
		fullLabel: "Arabic (Libya) · ar-LY",
	},
	{
		value: "ar-MA",
		label: "Arabic (Morocco)",
		fullLabel: "Arabic (Morocco) · ar-MA",
	},
	{
		value: "ar-OM",
		label: "Arabic (Oman)",
		fullLabel: "Arabic (Oman) · ar-OM",
	},
	{
		value: "ar-PS",
		label: "Arabic (Palestinian Territories)",
		fullLabel: "Arabic (Palestinian Territories) · ar-PS",
	},
	{
		value: "ar-QA",
		label: "Arabic (Qatar)",
		fullLabel: "Arabic (Qatar) · ar-QA",
	},
	{
		value: "ar-SA",
		label: "Arabic (Saudi Arabia)",
		fullLabel: "Arabic (Saudi Arabia) · ar-SA",
	},
	{
		value: "ar-SY",
		label: "Arabic (Syria)",
		fullLabel: "Arabic (Syria) · ar-SY",
	},
	{
		value: "ar-TN",
		label: "Arabic (Tunisia)",
		fullLabel: "Arabic (Tunisia) · ar-TN",
	},
	{
		value: "ar-YE",
		label: "Arabic (Yemen)",
		fullLabel: "Arabic (Yemen) · ar-YE",
	},
	{ value: "as-IN", label: "Assamese", fullLabel: "Assamese · as-IN" },
	{ value: "az-AZ", label: "Azerbaijani", fullLabel: "Azerbaijani · az-AZ" },
	{ value: "be-BY", label: "Belarusian", fullLabel: "Belarusian · be-BY" },
	{ value: "bg-BG", label: "Bulgarian", fullLabel: "Bulgarian · bg-BG" },
	{
		value: "bn-IN",
		label: "Bangla (India)",
		fullLabel: "Bangla (India) · bn-IN",
	},
	{ value: "bs-BA", label: "Bosnian", fullLabel: "Bosnian · bs-BA" },
	{ value: "ca-ES", label: "Catalan", fullLabel: "Catalan · ca-ES" },
	{ value: "cs-CZ", label: "Czech", fullLabel: "Czech · cs-CZ" },
	{ value: "cy-GB", label: "Welsh", fullLabel: "Welsh · cy-GB" },
	{ value: "da-DK", label: "Danish", fullLabel: "Danish · da-DK" },
	{
		value: "de-AT",
		label: "German (Austria)",
		fullLabel: "German (Austria) · de-AT",
	},
	{
		value: "de-CH",
		label: "German (Switzerland)",
		fullLabel: "German (Switzerland) · de-CH",
	},
	{
		value: "de-DE",
		label: "German (Germany)",
		fullLabel: "German (Germany) · de-DE",
	},
	{ value: "el-GR", label: "Greek", fullLabel: "Greek · el-GR" },
	{
		value: "en-AU",
		label: "English (Australia)",
		fullLabel: "English (Australia) · en-AU",
	},
	{
		value: "en-CA",
		label: "English (Canada)",
		fullLabel: "English (Canada) · en-CA",
	},
	{
		value: "en-GB",
		label: "English (United Kingdom)",
		fullLabel: "English (United Kingdom) · en-GB",
	},
	{
		value: "en-GH",
		label: "English (Ghana)",
		fullLabel: "English (Ghana) · en-GH",
	},
	{
		value: "en-HK",
		label: "English (Hong Kong)",
		fullLabel: "English (Hong Kong) · en-HK",
	},
	{
		value: "en-IE",
		label: "English (Ireland)",
		fullLabel: "English (Ireland) · en-IE",
	},
	{
		value: "en-IN",
		label: "English (India)",
		fullLabel: "English (India) · en-IN",
	},
	{
		value: "en-KE",
		label: "English (Kenya)",
		fullLabel: "English (Kenya) · en-KE",
	},
	{
		value: "en-NG",
		label: "English (Nigeria)",
		fullLabel: "English (Nigeria) · en-NG",
	},
	{
		value: "en-NZ",
		label: "English (New Zealand)",
		fullLabel: "English (New Zealand) · en-NZ",
	},
	{
		value: "en-PH",
		label: "English (Philippines)",
		fullLabel: "English (Philippines) · en-PH",
	},
	{
		value: "en-SG",
		label: "English (Singapore)",
		fullLabel: "English (Singapore) · en-SG",
	},
	{
		value: "en-TZ",
		label: "English (Tanzania)",
		fullLabel: "English (Tanzania) · en-TZ",
	},
	{
		value: "en-US",
		label: "English (United States)",
		fullLabel: "English (United States) · en-US",
	},
	{
		value: "en-ZA",
		label: "English (South Africa)",
		fullLabel: "English (South Africa) · en-ZA",
	},
	{
		value: "es-AR",
		label: "Spanish (Argentina)",
		fullLabel: "Spanish (Argentina) · es-AR",
	},
	{
		value: "es-BO",
		label: "Spanish (Bolivia)",
		fullLabel: "Spanish (Bolivia) · es-BO",
	},
	{
		value: "es-CL",
		label: "Spanish (Chile)",
		fullLabel: "Spanish (Chile) · es-CL",
	},
	{
		value: "es-CO",
		label: "Spanish (Colombia)",
		fullLabel: "Spanish (Colombia) · es-CO",
	},
	{
		value: "es-CR",
		label: "Spanish (Costa Rica)",
		fullLabel: "Spanish (Costa Rica) · es-CR",
	},
	{
		value: "es-CU",
		label: "Spanish (Cuba)",
		fullLabel: "Spanish (Cuba) · es-CU",
	},
	{
		value: "es-DO",
		label: "Spanish (Dominican Republic)",
		fullLabel: "Spanish (Dominican Republic) · es-DO",
	},
	{
		value: "es-EC",
		label: "Spanish (Ecuador)",
		fullLabel: "Spanish (Ecuador) · es-EC",
	},
	{
		value: "es-ES",
		label: "Spanish (Spain)",
		fullLabel: "Spanish (Spain) · es-ES",
	},
	{
		value: "es-GQ",
		label: "Spanish (Equatorial Guinea)",
		fullLabel: "Spanish (Equatorial Guinea) · es-GQ",
	},
	{
		value: "es-GT",
		label: "Spanish (Guatemala)",
		fullLabel: "Spanish (Guatemala) · es-GT",
	},
	{
		value: "es-HN",
		label: "Spanish (Honduras)",
		fullLabel: "Spanish (Honduras) · es-HN",
	},
	{
		value: "es-MX",
		label: "Spanish (Mexico)",
		fullLabel: "Spanish (Mexico) · es-MX",
	},
	{
		value: "es-NI",
		label: "Spanish (Nicaragua)",
		fullLabel: "Spanish (Nicaragua) · es-NI",
	},
	{
		value: "es-PA",
		label: "Spanish (Panama)",
		fullLabel: "Spanish (Panama) · es-PA",
	},
	{
		value: "es-PE",
		label: "Spanish (Peru)",
		fullLabel: "Spanish (Peru) · es-PE",
	},
	{
		value: "es-PR",
		label: "Spanish (Puerto Rico)",
		fullLabel: "Spanish (Puerto Rico) · es-PR",
	},
	{
		value: "es-PY",
		label: "Spanish (Paraguay)",
		fullLabel: "Spanish (Paraguay) · es-PY",
	},
	{
		value: "es-SV",
		label: "Spanish (El Salvador)",
		fullLabel: "Spanish (El Salvador) · es-SV",
	},
	{
		value: "es-US",
		label: "Spanish (United States)",
		fullLabel: "Spanish (United States) · es-US",
	},
	{
		value: "es-UY",
		label: "Spanish (Uruguay)",
		fullLabel: "Spanish (Uruguay) · es-UY",
	},
	{
		value: "es-VE",
		label: "Spanish (Venezuela)",
		fullLabel: "Spanish (Venezuela) · es-VE",
	},
	{ value: "et-EE", label: "Estonian", fullLabel: "Estonian · et-EE" },
	{ value: "eu-ES", label: "Basque", fullLabel: "Basque · eu-ES" },
	{ value: "fa-IR", label: "Persian", fullLabel: "Persian · fa-IR" },
	{ value: "fi-FI", label: "Finnish", fullLabel: "Finnish · fi-FI" },
	{ value: "fil-PH", label: "Filipino", fullLabel: "Filipino · fil-PH" },
	{
		value: "fr-BE",
		label: "French (Belgium)",
		fullLabel: "French (Belgium) · fr-BE",
	},
	{
		value: "fr-CA",
		label: "French (Canada)",
		fullLabel: "French (Canada) · fr-CA",
	},
	{
		value: "fr-CH",
		label: "French (Switzerland)",
		fullLabel: "French (Switzerland) · fr-CH",
	},
	{
		value: "fr-FR",
		label: "French (France)",
		fullLabel: "French (France) · fr-FR",
	},
	{ value: "ga-IE", label: "Irish", fullLabel: "Irish · ga-IE" },
	{ value: "gl-ES", label: "Galician", fullLabel: "Galician · gl-ES" },
	{ value: "gu-IN", label: "Gujarati", fullLabel: "Gujarati · gu-IN" },
	{ value: "he-IL", label: "Hebrew", fullLabel: "Hebrew · he-IL" },
	{ value: "hi-IN", label: "Hindi", fullLabel: "Hindi · hi-IN" },
	{ value: "hr-HR", label: "Croatian", fullLabel: "Croatian · hr-HR" },
	{ value: "hu-HU", label: "Hungarian", fullLabel: "Hungarian · hu-HU" },
	{ value: "hy-AM", label: "Armenian", fullLabel: "Armenian · hy-AM" },
	{ value: "id-ID", label: "Indonesian", fullLabel: "Indonesian · id-ID" },
	{ value: "is-IS", label: "Icelandic", fullLabel: "Icelandic · is-IS" },
	{
		value: "it-CH",
		label: "Italian (Switzerland)",
		fullLabel: "Italian (Switzerland) · it-CH",
	},
	{
		value: "it-IT",
		label: "Italian (Italy)",
		fullLabel: "Italian (Italy) · it-IT",
	},
	{ value: "ja-JP", label: "Japanese", fullLabel: "Japanese · ja-JP" },
	{ value: "jv-ID", label: "Javanese", fullLabel: "Javanese · jv-ID" },
	{ value: "ka-GE", label: "Georgian", fullLabel: "Georgian · ka-GE" },
	{ value: "kk-KZ", label: "Kazakh", fullLabel: "Kazakh · kk-KZ" },
	{ value: "km-KH", label: "Khmer", fullLabel: "Khmer · km-KH" },
	{ value: "kn-IN", label: "Kannada", fullLabel: "Kannada · kn-IN" },
	{ value: "ko-KR", label: "Korean", fullLabel: "Korean · ko-KR" },
	{ value: "lo-LA", label: "Lao", fullLabel: "Lao · lo-LA" },
	{ value: "lt-LT", label: "Lithuanian", fullLabel: "Lithuanian · lt-LT" },
	{ value: "lv-LV", label: "Latvian", fullLabel: "Latvian · lv-LV" },
	{ value: "mk-MK", label: "Macedonian", fullLabel: "Macedonian · mk-MK" },
	{ value: "ml-IN", label: "Malayalam", fullLabel: "Malayalam · ml-IN" },
	{ value: "mn-MN", label: "Mongolian", fullLabel: "Mongolian · mn-MN" },
	{ value: "mr-IN", label: "Marathi", fullLabel: "Marathi · mr-IN" },
	{ value: "ms-MY", label: "Malay", fullLabel: "Malay · ms-MY" },
	{ value: "mt-MT", label: "Maltese", fullLabel: "Maltese · mt-MT" },
	{ value: "my-MM", label: "Burmese", fullLabel: "Burmese · my-MM" },
	{
		value: "nb-NO",
		label: "Norwegian Bokmal",
		fullLabel: "Norwegian Bokmal · nb-NO",
	},
	{ value: "ne-NP", label: "Nepali", fullLabel: "Nepali · ne-NP" },
	{
		value: "nl-BE",
		label: "Dutch (Belgium)",
		fullLabel: "Dutch (Belgium) · nl-BE",
	},
	{
		value: "nl-NL",
		label: "Dutch (Netherlands)",
		fullLabel: "Dutch (Netherlands) · nl-NL",
	},
	{ value: "or-IN", label: "Odia (India)", fullLabel: "Odia (India) · or-IN" },
	{
		value: "pa-IN",
		label: "Punjabi (India)",
		fullLabel: "Punjabi (India) · pa-IN",
	},
	{ value: "pl-PL", label: "Polish", fullLabel: "Polish · pl-PL" },
	{ value: "ps-AF", label: "Pashto", fullLabel: "Pashto · ps-AF" },
	{
		value: "pt-BR",
		label: "Portuguese (Brazil)",
		fullLabel: "Portuguese (Brazil) · pt-BR",
	},
	{
		value: "pt-PT",
		label: "Portuguese (Portugal)",
		fullLabel: "Portuguese (Portugal) · pt-PT",
	},
	{ value: "ro-RO", label: "Romanian", fullLabel: "Romanian · ro-RO" },
	{ value: "ru-RU", label: "Russian", fullLabel: "Russian · ru-RU" },
	{ value: "si-LK", label: "Sinhala", fullLabel: "Sinhala · si-LK" },
	{ value: "sk-SK", label: "Slovak", fullLabel: "Slovak · sk-SK" },
	{ value: "sl-SI", label: "Slovenian", fullLabel: "Slovenian · sl-SI" },
	{ value: "so-SO", label: "Somali", fullLabel: "Somali · so-SO" },
	{ value: "sq-AL", label: "Albanian", fullLabel: "Albanian · sq-AL" },
	{ value: "sr-RS", label: "Serbian", fullLabel: "Serbian · sr-RS" },
	{ value: "sv-SE", label: "Swedish", fullLabel: "Swedish · sv-SE" },
	{
		value: "sw-KE",
		label: "Swahili (Kenya)",
		fullLabel: "Swahili (Kenya) · sw-KE",
	},
	{
		value: "sw-TZ",
		label: "Swahili (Tanzania)",
		fullLabel: "Swahili (Tanzania) · sw-TZ",
	},
	{
		value: "ta-IN",
		label: "Tamil (India)",
		fullLabel: "Tamil (India) · ta-IN",
	},
	{ value: "tl-PH", label: "Filipino", fullLabel: "Filipino · tl-PH" },
	{ value: "te-IN", label: "Telugu", fullLabel: "Telugu · te-IN" },
	{ value: "th-TH", label: "Thai", fullLabel: "Thai · th-TH" },
	{ value: "tr-TR", label: "Turkish", fullLabel: "Turkish · tr-TR" },
	{ value: "uk-UA", label: "Ukrainian", fullLabel: "Ukrainian · uk-UA" },
	{ value: "ur-IN", label: "Urdu (India)", fullLabel: "Urdu (India) · ur-IN" },
	{ value: "uz-UZ", label: "Uzbek", fullLabel: "Uzbek · uz-UZ" },
	{ value: "vi-VN", label: "Vietnamese", fullLabel: "Vietnamese · vi-VN" },
	{ value: "wuu-CN", label: "Wu Chinese", fullLabel: "Wu Chinese · wuu-CN" },
	{
		value: "yue-CN",
		label: "Cantonese (China)",
		fullLabel: "Cantonese (China) · yue-CN",
	},
	{
		value: "zh-CN",
		label: "Chinese (China)",
		fullLabel: "Chinese (China) · zh-CN",
	},
	{
		value: "zh-CN-shandong",
		label: "Chinese (Jilu Mandarin, Simplified)",
		fullLabel: "Chinese (Jilu Mandarin, Simplified) · zh-CN-shandong",
	},
	{
		value: "zh-CN-sichuan",
		label: "Chinese (Southwestern Mandarin, Simplified)",
		fullLabel: "Chinese (Southwestern Mandarin, Simplified) · zh-CN-sichuan",
	},
	{
		value: "zh-HK",
		label: "Chinese (Hong Kong)",
		fullLabel: "Chinese (Hong Kong) · zh-HK",
	},
	{
		value: "zh-TW",
		label: "Chinese (Taiwan)",
		fullLabel: "Chinese (Taiwan) · zh-TW",
	},
	{ value: "zu-ZA", label: "Zulu", fullLabel: "Zulu · zu-ZA" },
	{
		value: "cmn-CN",
		label: "Chinese (Zhongyuan Mandarin, Simplified)",
		fullLabel: "Chinese (Zhongyuan Mandarin, Simplified) · cmn-CN",
	},
	{
		value: "hsn-CN",
		label: "Chinese (Xiang, Simplified)",
		fullLabel: "Chinese (Xiang, Simplified) · hsn-CN",
	},
	{
		value: "nan-CN",
		label: "Chinese (Min Nan, Simplified)",
		fullLabel: "Chinese (Min Nan, Simplified) · nan-CN",
	},
] as const satisfies readonly LanguageOption[];

export const MAX_SOURCE_LANGUAGES = 4;
export const MAX_TARGET_LANGUAGES = 10;
export const DEFAULT_SINGLE_SOURCE_LANGUAGE: LanguageCode = "zh-CN";
export const DEFAULT_MULTI_SOURCE_LANGUAGES: LanguageCode[] = [
	"zh-CN",
	"en-US",
];
export const DEFAULT_TARGET_LANGUAGES: LanguageCode[] = ["en-US"];

export type RoomLanguageSelection = {
	recognitionMode: RecognitionMode | "auto";
	sourceLanguages: string[];
	targetLanguages: string[];
};

export const resolveSourceLanguagesForRecognitionModeChange = ({
	sourceLanguages,
}: {
	currentMode: RecognitionMode | "auto";
	nextMode: RecognitionMode | "auto";
	sourceLanguages: LanguageCode[];
}): LanguageCode[] => {
	return uniqueSupportedLanguages(sourceLanguages);
};

export type ValidRoomLanguageSelection = {
	recognitionMode: RecognitionMode;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	// When `recognitionMode === "auto"`, Shengwang auto-detects the source
	// language from the spoken audio. `sourceLanguages` is then the literal
	// sentinel ["auto"] and `targetLanguages` is the user's translation pick.
};

const supportedValues = new Set<string>(
	SUPPORTED_LANGUAGES.map((language) => language.value),
);

export const isSupportedLanguage = (value: string): value is LanguageCode =>
	supportedValues.has(value);

export const getLanguageLabel = (value: string) =>
	SUPPORTED_LANGUAGES.find((language) => language.value === value)?.label ??
	value;

const uniqueSupportedLanguages = (values: string[]) => {
	const seen = new Set<string>();
	const result: LanguageCode[] = [];

	for (const value of values) {
		if (!isSupportedLanguage(value) || seen.has(value)) {
			continue;
		}
		seen.add(value);
		result.push(value);
	}

	return result;
};

export const normalizeLanguageSelection = ({
	recognitionMode,
	sourceLanguages,
	targetLanguages,
}: RoomLanguageSelection): ValidRoomLanguageSelection => {
	if (recognitionMode === "auto") {
		const normalizedTargets = uniqueSupportedLanguages(targetLanguages).slice(
			0,
			MAX_TARGET_LANGUAGES,
		);
		const targetLanguagesWithFallback =
			normalizedTargets.length > 0
				? normalizedTargets
				: DEFAULT_TARGET_LANGUAGES;
		return {
			recognitionMode: "auto",
			sourceLanguages: [AUTO_LANGUAGE_TOKEN],
			targetLanguages: targetLanguagesWithFallback,
		};
	}

	const normalizedMode: RecognitionMode =
		recognitionMode === "multi" ? "multi" : "single";
	const normalizedSources =
		normalizedMode === "single"
			? uniqueSupportedLanguages(sourceLanguages).slice(0, 1)
			: uniqueSupportedLanguages(sourceLanguages).slice(
					0,
					MAX_SOURCE_LANGUAGES,
				);
	const sourceFallback =
		normalizedMode === "multi"
			? DEFAULT_MULTI_SOURCE_LANGUAGES
			: [DEFAULT_SINGLE_SOURCE_LANGUAGE];
	const sourceLanguagesWithFallback =
		normalizedSources.length > 0 ? normalizedSources : sourceFallback;
	const normalizedTargets = uniqueSupportedLanguages(targetLanguages).slice(
		0,
		MAX_TARGET_LANGUAGES,
	);
	const targetLanguagesWithFallback =
		normalizedTargets.length > 0 ? normalizedTargets : DEFAULT_TARGET_LANGUAGES;
	const targetLanguagesForMode =
		normalizedMode === "single"
			? targetLanguagesWithFallback.filter(
					(language) => language !== sourceLanguagesWithFallback[0],
				)
			: targetLanguagesWithFallback;

	return {
		recognitionMode: normalizedMode,
		sourceLanguages: sourceLanguagesWithFallback,
		targetLanguages: targetLanguagesForMode,
	};
};

export type LanguageValidationResult =
	| { ok: true; selection: ValidRoomLanguageSelection }
	| { ok: false; message: string };

export const validateLanguageSelection = (
	selection: RoomLanguageSelection,
): LanguageValidationResult => {
	if (
		selection.recognitionMode !== "single" &&
		selection.recognitionMode !== "multi" &&
		selection.recognitionMode !== "auto"
	) {
		return { ok: false, message: "Invalid recognition mode" };
	}
	if (selection.recognitionMode === "auto") {
		if (selection.targetLanguages.length < 1) {
			return { ok: false, message: "Select 1 to 10 target languages" };
		}
		if (selection.targetLanguages.length > MAX_TARGET_LANGUAGES) {
			return { ok: false, message: "Select 1 to 10 target languages" };
		}
		for (const language of selection.targetLanguages) {
			if (!isSupportedLanguage(language)) {
				return {
					ok: false,
					message: `Unsupported target language: ${language}`,
				};
			}
		}
		return { ok: true, selection: normalizeLanguageSelection(selection) };
	}
	if (selection.sourceLanguages.length < 1) {
		return { ok: false, message: "Select at least one source language" };
	}
	if (selection.targetLanguages.length < 1) {
		return { ok: false, message: "Select 1 to 10 target languages" };
	}
	if (selection.sourceLanguages.length > MAX_SOURCE_LANGUAGES) {
		return { ok: false, message: "Select at most 4 source languages" };
	}
	if (selection.targetLanguages.length > MAX_TARGET_LANGUAGES) {
		return { ok: false, message: "Select 1 to 10 target languages" };
	}
	for (const language of selection.sourceLanguages) {
		if (!isSupportedLanguage(language)) {
			return { ok: false, message: `Unsupported source language: ${language}` };
		}
	}
	for (const language of selection.targetLanguages) {
		if (!isSupportedLanguage(language)) {
			return { ok: false, message: `Unsupported target language: ${language}` };
		}
	}

	const normalized = normalizeLanguageSelection(selection);
	if (
		selection.recognitionMode === "single" &&
		normalized.sourceLanguages.length !== 1
	) {
		return {
			ok: false,
			message: "Single recognition requires one source language",
		};
	}
	if (
		selection.recognitionMode === "multi" &&
		(normalized.sourceLanguages.length < 1 ||
			normalized.sourceLanguages.length > MAX_SOURCE_LANGUAGES)
	) {
		return {
			ok: false,
			message: "Multi recognition requires 1 to 4 source languages",
		};
	}
	if (
		selection.recognitionMode === "single" &&
		selection.targetLanguages.includes(normalized.sourceLanguages[0])
	) {
		return {
			ok: false,
			message: "Target languages must not include the single source language",
		};
	}

	return { ok: true, selection: normalized };
};
