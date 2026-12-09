import AgoraToken from "agora-token";
import { createServerFetch } from "#/lib/server/http-log";
import {
	createSessionId,
	isValidChannelName,
	type SttSessionStartRequest,
	type SttSessionStartResponse,
} from "../domain";
import { validateLanguageSelection } from "../languages";
import {
	buildCaptionFileNamePrefixList,
	mapCaptionProviderToShengwangVendor,
} from "./caption-prefix";
import type { AgoraServerConfig } from "./env";
import { getAgoraServerConfig } from "./env";
import { createRtcToken } from "./tokens";

const { RtcRole, RtcTokenBuilder } = AgoraToken;

export type ShengwangJoinResponse = {
	agent_id: string;
	create_ts: number | null;
	status: string;
};

export type ShengwangAgentStatusResponse = {
	agent_id?: string;
	create_ts?: number | null;
	status?: string;
	[key: string]: unknown;
};

const basicAuthHeader = ({
	sttRestBasicAuth,
	sttRestAuthKey,
	sttRestAuthSecret,
}: {
	sttRestBasicAuth?: string;
	sttRestAuthKey: string;
	sttRestAuthSecret: string;
}) => {
	if (sttRestBasicAuth) {
		return sttRestBasicAuth.startsWith("Basic ")
			? sttRestBasicAuth
			: `Basic ${sttRestBasicAuth}`;
	}

	return `Basic ${Buffer.from(
		`${sttRestAuthKey}:${sttRestAuthSecret}`,
	).toString("base64")}`;
};

const STT_JOIN_TOKEN_TTL_SECONDS = 300;

const parseJsonObject = (text: string) => {
	if (!text) {
		return {};
	}

	try {
		const data = JSON.parse(text);
		return data && typeof data === "object"
			? (data as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
};

const formatShengwangError = (
	data: Record<string, unknown>,
	status: number,
) => {
	const reason = typeof data.reason === "string" ? data.reason : undefined;
	const message =
		typeof data.message === "string"
			? data.message
			: typeof data.msg === "string"
				? data.msg
				: typeof data.detail === "string"
					? data.detail
					: undefined;

	if (reason === "ServiceNotEnabled") {
		return "当前声网项目未开通实时转写服务（ServiceNotEnabled），请在声网控制台为该 App ID 开通 STT 服务后重试。";
	}

	return message ?? `Shengwang STT request failed with ${status}`;
};

const assertJsonResponse = async (response: Response) => {
	const text = await response.text();
	const data = parseJsonObject(text);
	if (!response.ok) {
		throw new Error(formatShengwangError(data, response.status));
	}

	return data as Record<string, unknown>;
};

export const startSttSession = async (
	request: SttSessionStartRequest,
	config: AgoraServerConfig = getAgoraServerConfig(),
): Promise<SttSessionStartResponse> => {
	if (!isValidChannelName(request.channelName)) {
		throw new Error("Invalid channelName");
	}

	if (!request.controllerUserId) {
		throw new Error("Missing controllerUserId");
	}

	const languageValidation = validateLanguageSelection(request);
	if (!languageValidation.ok) {
		throw new Error(languageValidation.message);
	}
	const { recognitionMode, sourceLanguages, targetLanguages } =
		languageValidation.selection;

	const sessionId = createSessionId();
	const { subBotUid, pubBotUid } = config;
	const botTokenConfig = config.usesDynamicToken
		? {
				subBotToken: createRtcToken({
					channelName: request.channelName,
					uid: subBotUid,
					config,
				}).token,
				pubBotToken: createRtcToken({
					channelName: request.channelName,
					uid: pubBotUid,
					config,
				}).token,
			}
		: {};
	const sttKeywords =
		request.keywords !== undefined ? request.keywords : config.sttKeywords;

	const body = {
		languages: sourceLanguages,
		...(sttKeywords.length > 0 ? { keywords: sttKeywords } : {}),
		name: `stt-group-${sessionId}`,
		maxIdleTime: config.maxIdleTimeSeconds,
		...(config.sttGraphId ? { graph_id: config.sttGraphId } : {}),

		...(config.captionStorage
			? {
					captionConfig: {
						sliceDuration: config.captionStorage.sliceDuration,
						storage: {
							vendor: mapCaptionProviderToShengwangVendor(
								config.captionStorage.provider,
							),
							region: config.captionStorage.regionCode,
							bucket: config.captionStorage.bucket,
							accessKey: config.captionStorage.accessKey,
							secretKey: config.captionStorage.secretKey,
							fileNamePrefix: buildCaptionFileNamePrefixList({
								prefixRoot: config.captionStorage.prefixRoot,
								channelName: request.channelName,
								sessionId,
							}),
						},
					},
				}
			: {}),
		rtcConfig: {
			channelName: request.channelName,
			subBotUid,
			pubBotUid,

			...botTokenConfig,
		},
		translateConfig: {
			forceTranslateInterval: config.sttForceTranslateIntervalSeconds,
			languages:
				recognitionMode === "auto"
					? [{ source: "auto", target: targetLanguages }]
					: sourceLanguages.map((source) => ({
							source,
							target: targetLanguages,
						})),
		},
	};
	const joinToken =
		!config.sttRestBasicAuth && config.usesDynamicToken
			? RtcTokenBuilder.buildTokenWithUid(
					config.appId,
					config.appCertificate,
					request.channelName,
					Number(subBotUid),
					RtcRole.SUBSCRIBER,
					STT_JOIN_TOKEN_TTL_SECONDS,
					STT_JOIN_TOKEN_TTL_SECONDS,
				)
			: undefined;
	if (joinToken === "") {
		throw new Error(
			"Invalid RTC App ID or App Certificate for STT REST authentication",
		);
	}
	const authorization = joinToken
		? `agora token="${joinToken}"`
		: basicAuthHeader(config);
	const joinUrl = `${config.sttRestBaseUrl}/projects/${config.appId}/join`;
	const headers = {
		Authorization: authorization,
		"Content-Type": "application/json",
	};

	const response = await createServerFetch(joinUrl, {
		method: "POST",
		headers,
		body: JSON.stringify(body),
	});
	const data = (await assertJsonResponse(response)) as ShengwangJoinResponse;

	if (!data.agent_id) {
		throw new Error("Shengwang STT join response missing agent_id");
	}

	return {
		appId: config.appId,
		sessionId,
		agentId: data.agent_id,
		status: data.status,
		controllerUserId: request.controllerUserId,
		recognitionMode,
		sourceLanguages,
		targetLanguages,
		subBotUid,
		pubBotUid,
		startedAt: Date.now(),
	};
};

export const stopSttSession = async (
	agentId: string,
	config = getAgoraServerConfig(),
) => {
	if (!agentId) {
		throw new Error("Missing agentId");
	}

	const response = await createServerFetch(
		`${config.sttRestBaseUrl}/projects/${config.appId}/agents/${agentId}/leave`,
		{
			method: "POST",
			headers: {
				Authorization: basicAuthHeader(config),
				"Content-Type": "application/json",
			},
		},
	);

	return assertJsonResponse(response);
};

export const getSttSessionStatus = async (
	agentId: string,
	configOverride?: AgoraServerConfig,
	signal?: AbortSignal,
): Promise<ShengwangAgentStatusResponse> => {
	if (!agentId) {
		throw new Error("Missing agentId");
	}

	const config = configOverride ?? getAgoraServerConfig();
	const response = await createServerFetch(
		`${config.sttRestBaseUrl}/projects/${config.appId}/agents/${agentId}`,
		{
			method: "GET",
			signal,
			headers: {
				Authorization: basicAuthHeader(config),
			},
		},
	);

	return assertJsonResponse(response) as Promise<ShengwangAgentStatusResponse>;
};

// Official v7 list API: filter on the server instead of exposing project-wide agents.
export const listRunningSttAgents = async (
	channelName: string,
	config = getAgoraServerConfig(),
): Promise<string[]> => {
	if (!isValidChannelName(channelName)) throw new Error("Invalid channelName");
	const results = await Promise.all(
		["1", "2", "5"].map(async (state) => {
			const agents: string[] = [];
			const cursors = new Set<string>();
			let cursor = "";
			do {
				const url = new URL(
					`${config.sttRestBaseUrl}/projects/${config.appId}/agents`,
				);
				url.search = new URLSearchParams({
					channel: channelName,
					state,
					from_time: "0",
					limit: "100",
					...(cursor ? { cursor } : {}),
				}).toString();
				const result = await assertJsonResponse(
					await createServerFetch(url.toString(), {
						method: "GET",
						headers: { Authorization: basicAuthHeader(config) },
						signal: AbortSignal.timeout(10000),
					}),
				);
				const data = result.data as
					| { list?: { agent_id?: string; status?: string }[] }
					| undefined;
				if (!Array.isArray(data?.list))
					throw new Error("Invalid STT list response");
				for (const item of data.list) {
					if (
						typeof item.agent_id === "string" &&
						["STARTING", "RUNNING", "RECOVERING"].includes(item.status ?? "")
					)
						agents.push(item.agent_id);
				}
				const next = (result.meta as { cursor?: unknown } | undefined)?.cursor;
				cursor = typeof next === "string" ? next : "";
				if (cursor && cursors.has(cursor))
					throw new Error("Invalid STT list cursor");
				if (cursor) cursors.add(cursor);
			} while (cursor);
			return agents;
		}),
	);
	return [...new Set(results.flat())];
};
