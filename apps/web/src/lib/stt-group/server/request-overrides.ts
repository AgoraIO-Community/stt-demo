import {
	type AgoraRuntimeConfig,
	type AgoraServerConfig,
	type EnvLike,
	getAgoraServerConfig,
	getRtcAgoraTokenConfig,
} from "./env";

export type ResolvedDeveloperOverrides = {
	customAppId?: string;
	requestBaseUrl?: string;
	xServiceNamespace?: string;
};

const APP_ID_PATTERN = /^[A-Za-z0-9]+$/;
const HEADER_VALUE_PATTERN = /^[A-Za-z0-9._-]+$/;
const INVALID_REQUEST_BASE_URL = "Invalid developer override: requestBaseUrl";
const INVALID_ALLOWED_BASE_URL =
	"AGORA_STT_ALLOWED_BASE_URLS contains an invalid URL";
const INVALID_DEFAULT_BASE_URL =
	"AGORA_STT_REST_BASE_URL contains an invalid URL";

const assertAppId = (value: string) => {
	if (!APP_ID_PATTERN.test(value)) {
		throw new Error("Invalid developer override: customAppId");
	}

	return value;
};

const normalizeHttpBaseUrl = (value: string, invalidMessage: string) => {
	const trimmed = value.trim();
	let url: URL;
	try {
		url = new URL(trimmed);
	} catch {
		throw new Error(invalidMessage);
	}

	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error(invalidMessage);
	}

	return trimmed.replace(/\/+$/, "");
};

const normalizeRequestBaseUrl = (value: string) =>
	normalizeHttpBaseUrl(value, INVALID_REQUEST_BASE_URL);

const getAllowedSttRestBaseUrls = (env: EnvLike, defaultBaseUrl: string) => {
	const allowedBaseUrls = new Set([
		normalizeHttpBaseUrl(defaultBaseUrl, INVALID_DEFAULT_BASE_URL),
	]);

	for (const configuredValue of (env.AGORA_STT_ALLOWED_BASE_URLS ?? "").split(
		",",
	)) {
		if (!configuredValue.trim()) {
			continue;
		}

		allowedBaseUrls.add(
			normalizeHttpBaseUrl(configuredValue, INVALID_ALLOWED_BASE_URL),
		);
	}

	return allowedBaseUrls;
};

const resolveSttRestBaseUrl = (
	env: EnvLike,
	defaultBaseUrl: string,
	requestedBaseUrl?: string,
) => {
	const allowedBaseUrls = getAllowedSttRestBaseUrls(env, defaultBaseUrl);
	if (!requestedBaseUrl) {
		return defaultBaseUrl;
	}

	const normalizedBaseUrl = normalizeRequestBaseUrl(requestedBaseUrl);
	if (!allowedBaseUrls.has(normalizedBaseUrl)) {
		throw new Error(`${INVALID_REQUEST_BASE_URL} is not allowed`);
	}

	return normalizedBaseUrl;
};

const assertHeaderValue = (value: string) => {
	if (!HEADER_VALUE_PATTERN.test(value)) {
		throw new Error("Invalid developer override: xServiceNamespace");
	}

	return value;
};

export const parseDeveloperOverrides = (
	input: unknown,
): ResolvedDeveloperOverrides => {
	if (typeof input !== "object" || input === null) {
		return {};
	}

	const record = input as Record<string, unknown>;
	if (record.applied !== true) {
		return {};
	}

	const overrides: ResolvedDeveloperOverrides = {};

	if (typeof record.customAppId === "string" && record.customAppId.trim()) {
		overrides.customAppId = assertAppId(record.customAppId.trim());
	}

	if (
		typeof record.requestBaseUrl === "string" &&
		record.requestBaseUrl.trim()
	) {
		overrides.requestBaseUrl = normalizeRequestBaseUrl(record.requestBaseUrl);
	}

	if (
		typeof record.xServiceNamespace === "string" &&
		record.xServiceNamespace.trim()
	) {
		overrides.xServiceNamespace = assertHeaderValue(
			record.xServiceNamespace.trim(),
		);
	}

	return overrides;
};

export const buildRtcTokenConfigWithOverrides = (
	env: EnvLike,
	overrides: ResolvedDeveloperOverrides,
): AgoraRuntimeConfig => {
	const config = getRtcAgoraTokenConfig(env);

	if (!overrides.customAppId) {
		return config;
	}

	return {
		...config,
		appId: overrides.customAppId,
	};
};

export const buildSttServerConfigWithOverrides = (
	env: EnvLike,
	overrides: ResolvedDeveloperOverrides,
): AgoraServerConfig => {
	const config = getAgoraServerConfig(env);
	const appId = overrides.customAppId ?? config.appId;

	return {
		...config,
		appId,
		sttRestAuthKey: env.AGORA_CUSTOMER_KEY || appId,
		sttRestAuthSecret: env.AGORA_CUSTOMER_SECRET || config.appCertificate,
		sttRestBaseUrl: resolveSttRestBaseUrl(
			env,
			config.sttRestBaseUrl,
			overrides.requestBaseUrl,
		),
		requestHeaders: overrides.xServiceNamespace
			? {
					"X-Service-Namespace": overrides.xServiceNamespace,
				}
			: {},
	};
};
