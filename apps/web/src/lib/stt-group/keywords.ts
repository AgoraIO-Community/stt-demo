export const MAX_STT_KEYWORDS = 500;

export type KeywordsErrorCode =
	| "invalid_json"
	| "root_not_object"
	| "unexpected_field"
	| "keywords_missing"
	| "keywords_not_array"
	| "keywords_too_many"
	| "keyword_not_string";

export type KeywordsValidation =
	| { ok: true; keywords: string[] }
	| { ok: false; code: KeywordsErrorCode };

export const validateKeywordsValue = (input: unknown): KeywordsValidation => {
	if (!Array.isArray(input)) {
		return { ok: false, code: "keywords_not_array" };
	}
	if (input.length > MAX_STT_KEYWORDS) {
		return { ok: false, code: "keywords_too_many" };
	}
	if (!input.every((item) => typeof item === "string")) {
		return { ok: false, code: "keyword_not_string" };
	}
	return { ok: true, keywords: input };
};

export const parseKeywordsEditorJson = (source: string): KeywordsValidation => {
	let parsed: unknown;
	try {
		parsed = JSON.parse(source);
	} catch {
		return { ok: false, code: "invalid_json" };
	}
	if (parsed === null || Array.isArray(parsed) || typeof parsed !== "object") {
		return { ok: false, code: "root_not_object" };
	}
	const record = parsed as Record<string, unknown>;
	if (Object.keys(record).some((key) => key !== "keywords")) {
		return { ok: false, code: "unexpected_field" };
	}
	if (!("keywords" in record)) {
		return { ok: false, code: "keywords_missing" };
	}
	return validateKeywordsValue(record.keywords);
};

export const formatKeywordsEditorValue = (keywords: string[]) =>
	JSON.stringify({ keywords }, null, 2);

export const getKeywordsValidationMessage = (code: KeywordsErrorCode) =>
	({
		invalid_json: "Invalid keywords: JSON syntax error",
		root_not_object: "Invalid keywords: root must be an object",
		unexpected_field: "Invalid keywords: only keywords is supported",
		keywords_missing: "Invalid keywords: keywords is required",
		keywords_not_array: "Invalid keywords: keywords must be an array",
		keywords_too_many: "Invalid keywords: at most 500 items are supported",
		keyword_not_string: "Invalid keywords: every item must be a string",
	})[code];
