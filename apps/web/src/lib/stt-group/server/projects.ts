import { getAgoraServerConfig, getRtcAgoraTokenConfig } from "./env";

const presetKey = "vendor-qx";

function readPreset() {
	if (process.env.VITE_LOCALE === "zh-CN") return undefined;
	const appId = process.env.STT_VENDOR_QX_APP_ID?.trim();
	const appCertificate = process.env.STT_VENDOR_QX_APP_CERTIFICATE?.trim();
	const basicAuth = process.env.STT_VENDOR_QX_BASIC_AUTH?.trim();
	if (appId && appCertificate && basicAuth) {
		return { appId, appCertificate, basicAuth };
	}
}

function requirePreset(key: string) {
	const preset = readPreset();
	if (key !== presetKey || !preset) {
		throw new Error("RTC project is unavailable");
	}
	return preset;
}

export function getRtcProjectConfig(key?: string) {
	if (!key) return getRtcAgoraTokenConfig();
	const { appId, appCertificate } = requirePreset(key);
	return { appId, appCertificate, usesDynamicToken: true };
}

export function getSttProjectConfig(key?: string) {
	const config = getAgoraServerConfig();
	if (!key) return config;
	const { appId, appCertificate, basicAuth } = requirePreset(key);
	return {
		...config,
		appId,
		appCertificate,
		usesDynamicToken: true,
		sttRestBasicAuth: basicAuth,
		sttRestAuthKey: process.env.AGORA_CUSTOMER_KEY || appId,
		sttRestAuthSecret: process.env.AGORA_CUSTOMER_SECRET || appCertificate,
	};
}

export function findRtcEnvironmentForAppId(appId: string) {
	if (appId === getRtcAgoraTokenConfig().appId) return "";
	if (appId === readPreset()?.appId) return presetKey;
	return undefined;
}

export function getRtcProjectKeys() {
	const preset = readPreset();
	if (preset && preset.appId !== getRtcAgoraTokenConfig().appId) {
		return ["", presetKey];
	}
	return [""];
}
