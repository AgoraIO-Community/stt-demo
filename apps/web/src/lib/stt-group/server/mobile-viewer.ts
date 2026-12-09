import { createHmac, timingSafeEqual } from "node:crypto";
import {
	createHumanUid,
	isValidChannelName,
	type RtmTokenResponse,
} from "../domain";
import type {
	MobileRoomDescriptor,
	MobileViewerLinkRequest,
	MobileViewerLinkResponse,
	MobileViewerSessionResponse,
	MobileViewerTokenPayload,
} from "../mobile-viewer";
import { getMobileViewerServerConfig } from "./env";
import {
	findRtcEnvironmentForAppId,
	getRtcProjectConfig,
	getSttProjectConfig,
} from "./projects";
import { listRunningSttAgents } from "./stt-rest";
import { createRtcToken, createRtmToken } from "./tokens";
import { getCachedViewerSttStatus } from "./viewer-stt-status-cache";

const textEncoder = new TextEncoder();

const base64UrlEncode = (value: string | Uint8Array) => {
	const bytes = typeof value === "string" ? textEncoder.encode(value) : value;
	return Buffer.from(bytes)
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/g, "");
};

const base64UrlDecode = (value: string) => {
	const padded = value.padEnd(
		value.length + ((4 - (value.length % 4)) % 4),
		"=",
	);
	return Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64");
};

const sign = (value: string, secret: string) =>
	base64UrlEncode(createHmac("sha256", secret).update(value).digest());

const parseJson = (value: Buffer): unknown =>
	JSON.parse(value.toString("utf8"));

const isActiveSttStatus = (status: unknown) =>
	status === "RUNNING" || status === "STARTING" || status === "RECOVERING";

const assertActiveSttStatus = (status: unknown) => {
	if (isActiveSttStatus(status)) return;
	if (["STOPPED", "STOPPING", "FAILED"].includes(String(status)))
		throw new Error("房间字幕已结束");
	if (status === "IDLE") throw new Error("ROOM_NOT_READY");
	throw new Error("Invalid STT status response");
};

const normalizeViewerBrandLogoUrl = (brandLogoUrl?: string | null) => {
	if (!brandLogoUrl) {
		return brandLogoUrl;
	}

	return brandLogoUrl.startsWith("data:") ? null : brandLogoUrl;
};

// A task-scoped configuration, not an expiring admission token. RTM stores it
// once at startup; only the server can sign the configuration a viewer submits.
export const createMobileRoomDescriptor = (
	input: Omit<MobileRoomDescriptor, "purpose" | "version" | "environment">,
) => {
	const payload: MobileRoomDescriptor = {
		...input,
		purpose: "room-viewer-config",
		version: 1,
		environment: process.env.APP_ENV ?? "dev",
		brandLogoUrl: normalizeViewerBrandLogoUrl(input.brandLogoUrl),
	};
	const body = base64UrlEncode(JSON.stringify(payload));
	return `${body}.${sign(`stt-room-v1.${body}`, getMobileViewerServerConfig().tokenSecret)}`;
};

export const verifyMobileRoomDescriptor = (
	descriptor: string,
): MobileRoomDescriptor | null => {
	try {
		const [body, signature, extra] = descriptor.split(".");
		if (!body || !signature || extra !== undefined || descriptor.length > 14000)
			return null;
		const expected = textEncoder.encode(
			sign(`stt-room-v1.${body}`, getMobileViewerServerConfig().tokenSecret),
		);
		const actual = textEncoder.encode(signature);
		if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
			return null;
		const payload = parseJson(base64UrlDecode(body)) as MobileRoomDescriptor;
		if (
			payload.purpose !== "room-viewer-config" ||
			payload.version !== 1 ||
			payload.environment !== (process.env.APP_ENV ?? "dev") ||
			!isValidChannelName(payload.channelName) ||
			!payload.appId ||
			!payload.sessionId ||
			!payload.agentId ||
			!/^\d+$/.test(payload.pubBotUid) ||
			!Array.isArray(payload.sourceLanguages) ||
			!payload.sourceLanguages.length ||
			!payload.sourceLanguages.every((v) => typeof v === "string") ||
			!Array.isArray(payload.targetLanguages) ||
			!payload.targetLanguages.length ||
			!payload.targetLanguages.every((v) => typeof v === "string") ||
			!["append", "aligned"].includes(payload.subtitleRenderMode) ||
			!["pb", "json"].includes(payload.subtitleMessageFormat)
		)
			return null;
		return payload;
	} catch {
		return null;
	}
};

const resolveViewerEnvironment = (appId: string) => {
	const key = findRtcEnvironmentForAppId(appId);
	if (key === undefined) throw new Error("ROOM_UNAVAILABLE");
	return key;
};

const getViewerSttConfig = (appId?: string) =>
	appId ? getSttProjectConfig(resolveViewerEnvironment(appId)) : undefined;

export const exchangeMobileRoomDescriptor = async ({
	descriptor,
	channelName,
	viewerToken,
	now = Math.floor(Date.now() / 1000),
}: {
	descriptor: string;
	channelName: string;
	viewerToken?: string;
	now?: number;
}) => {
	const payload = verifyMobileRoomDescriptor(descriptor);
	if (!payload || payload.channelName !== channelName)
		throw new Error("ROOM_UNAVAILABLE");
	const rtcEnvironment = resolveViewerEnvironment(payload.appId);
	const agents = rtcEnvironment
		? await listRunningSttAgents(channelName, getViewerSttConfig(payload.appId))
		: await listRunningSttAgents(channelName);
	if (agents.length > 1) throw new Error("ROOM_CONFLICT");
	if (!agents.includes(payload.agentId)) throw new Error("ROOM_UNAVAILABLE");
	const {
		purpose: _purpose,
		version: _version,
		appId: _appId,
		environment: _environment,
		...configuration
	} = payload;
	const { tokenSecret, tokenMaxAgeSeconds } = getMobileViewerServerConfig();
	// An expired, correctly signed proof may retain its UID only for this same
	// task. The independently verified descriptor authorizes the new admission.
	const previous = viewerToken
		? verifyMobileViewerToken({
				token: viewerToken,
				secret: tokenSecret,
				now: 0,
			})
		: null;
	const viewerUid =
		previous?.sessionId === payload.sessionId &&
		previous.appId === (rtcEnvironment ? payload.appId : undefined) &&
		previous.agentId === payload.agentId &&
		previous.channelName === channelName &&
		/^\d+$/.test(previous.viewerUid ?? "")
			? (previous.viewerUid ?? createHumanUid())
			: createHumanUid();
	const token = createMobileViewerToken({
		payload: {
			...configuration,
			...(rtcEnvironment ? { appId: payload.appId } : {}),
			viewerUid,
		},
		now,
		secret: tokenSecret,
		maxAgeSeconds: tokenMaxAgeSeconds,
	});
	return {
		...(await createMobileViewerSession({ viewerToken: token, now })),
		viewerToken: token,
	};
};

export const checkMobileViewerSession = async (viewerToken: string) => {
	const payload = verifyMobileViewerToken({
		token: viewerToken,
		secret: getMobileViewerServerConfig().tokenSecret,
	});
	if (!payload) throw new Error("链接无效或已过期");
	const status = await getCachedViewerSttStatus(
		payload.agentId,
		getViewerSttConfig(payload.appId),
	);
	assertActiveSttStatus(status.status);
	return {
		sessionId: payload.sessionId,
		agentId: payload.agentId,
		expiresAt: payload.exp * 1000,
	};
};

export const createMobileViewerToken = ({
	now = Math.floor(Date.now() / 1000),
	payload,
	secret,
	maxAgeSeconds,
}: {
	now?: number;
	payload: Omit<MobileViewerTokenPayload, "iat" | "exp">;
	secret: string;
	maxAgeSeconds: number;
}) => {
	const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
	const fullPayload: MobileViewerTokenPayload = {
		...payload,
		iat: now,
		exp: now + maxAgeSeconds,
	};
	const body = base64UrlEncode(JSON.stringify(fullPayload));
	const unsignedToken = `${header}.${body}`;
	return `${unsignedToken}.${sign(unsignedToken, secret)}`;
};

export const verifyMobileViewerToken = ({
	now = Math.floor(Date.now() / 1000),
	secret,
	token,
}: {
	now?: number;
	secret: string;
	token: string;
}): MobileViewerTokenPayload | null => {
	const parts = token.split(".");
	if (parts.length !== 3) {
		return null;
	}

	const [header, payload, signature] = parts;
	if (!header || !payload || !signature) {
		return null;
	}

	const unsignedToken = `${header}.${payload}`;
	const expectedSignature = sign(unsignedToken, secret);
	const signatureBytes = textEncoder.encode(signature);
	const expectedSignatureBytes = textEncoder.encode(expectedSignature);

	if (
		signatureBytes.length !== expectedSignatureBytes.length ||
		!timingSafeEqual(signatureBytes, expectedSignatureBytes)
	) {
		return null;
	}

	try {
		const parsedHeader = parseJson(base64UrlDecode(header));
		const parsedPayload = parseJson(base64UrlDecode(payload));
		if (
			typeof parsedHeader !== "object" ||
			parsedHeader === null ||
			!("alg" in parsedHeader) ||
			parsedHeader.alg !== "HS256" ||
			typeof parsedPayload !== "object" ||
			parsedPayload === null ||
			!("exp" in parsedPayload) ||
			typeof parsedPayload.exp !== "number" ||
			!("iat" in parsedPayload) ||
			typeof parsedPayload.iat !== "number" ||
			parsedPayload.exp <= now
		) {
			return null;
		}

		return parsedPayload as MobileViewerTokenPayload;
	} catch {
		return null;
	}
};

export const createMobileViewerLink = async ({
	now = Math.floor(Date.now() / 1000),
	requestOrigin,
	channelName,
	sessionId,
	agentId,
	pubBotUid,
	sourceLanguages,
	targetLanguages,
	subtitleRenderMode,
	subtitleMessageFormat,
	brandName,
	brandLogoUrl,
}: MobileViewerLinkRequest & {
	now?: number;
	requestOrigin: string;
}): Promise<MobileViewerLinkResponse> => {
	if (!isValidChannelName(channelName)) {
		throw new Error("Invalid channelName");
	}

	if (!sessionId || !agentId || !pubBotUid) {
		throw new Error("Missing mobile viewer session data");
	}

	const status = await getCachedViewerSttStatus(agentId);
	assertActiveSttStatus(status.status);

	const { tokenSecret, tokenMaxAgeSeconds } = getMobileViewerServerConfig();
	const safeBrandLogoUrl = normalizeViewerBrandLogoUrl(brandLogoUrl);
	const viewerToken = createMobileViewerToken({
		now,
		secret: tokenSecret,
		maxAgeSeconds: tokenMaxAgeSeconds,
		payload: {
			channelName,
			sessionId,
			agentId,
			pubBotUid,
			sourceLanguages,
			targetLanguages,
			subtitleRenderMode,
			subtitleMessageFormat,
			brandName,
			brandLogoUrl: safeBrandLogoUrl,
		},
	});

	return {
		viewerToken,
		viewerUrl: `${requestOrigin}/mobile?channelName=${encodeURIComponent(channelName)}`,
		expiresAt: (now + tokenMaxAgeSeconds) * 1000,
	};
};

export const createMobileViewerSession = async ({
	now = Math.floor(Date.now() / 1000),
	viewerToken,
}: {
	now?: number;
	viewerToken: string;
}): Promise<MobileViewerSessionResponse> => {
	const { tokenSecret } = getMobileViewerServerConfig();
	const payload = verifyMobileViewerToken({
		now,
		secret: tokenSecret,
		token: viewerToken,
	});

	if (!payload) {
		throw new Error("链接无效或已过期");
	}

	const status = await getCachedViewerSttStatus(
		payload.agentId,
		getViewerSttConfig(payload.appId),
	);
	assertActiveSttStatus(status.status);

	const rtcToken = createRtcToken({
		channelName: payload.channelName,
		uid: payload.viewerUid ?? createHumanUid(),
		viewer: true,
		config: payload.appId
			? getRtcProjectConfig(resolveViewerEnvironment(payload.appId))
			: undefined,
	});
	return {
		appId: rtcToken.appId,
		channelName: payload.channelName,
		uid: rtcToken.uid,
		token: rtcToken.token,
		pubBotUid: payload.pubBotUid,
		sourceLanguages: payload.sourceLanguages,
		targetLanguages: payload.targetLanguages,
		subtitleRenderMode: payload.subtitleRenderMode,
		subtitleMessageFormat: payload.subtitleMessageFormat,
		brandName: payload.brandName,
		brandLogoUrl: payload.brandLogoUrl,
		sessionId: payload.sessionId,
		expiresAt: payload.exp * 1000,
	};
};

export const createMobileViewerRtmToken = async ({
	now = Math.floor(Date.now() / 1000),
	viewerToken,
	userId,
	createToken = createRtmToken,
}: {
	now?: number;
	viewerToken: string;
	userId: string;
	createToken?: (input: { userId: string }) => RtmTokenResponse;
}): Promise<RtmTokenResponse> => {
	const { tokenSecret } = getMobileViewerServerConfig();
	const payload = verifyMobileViewerToken({
		now,
		secret: tokenSecret,
		token: viewerToken,
	});

	if (!payload) {
		throw new Error("链接无效或已过期");
	}

	const status = await getCachedViewerSttStatus(
		payload.agentId,
		getViewerSttConfig(payload.appId),
	);
	assertActiveSttStatus(status.status);

	if (!userId) {
		throw new Error("Invalid request: userId is required");
	}
	if (payload.viewerUid && payload.viewerUid !== userId)
		throw new Error("Invalid viewer identity");

	return createToken({ userId });
};
