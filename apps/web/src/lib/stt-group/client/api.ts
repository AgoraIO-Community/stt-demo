import type {
	RtcTokenRequest,
	RtcTokenResponse,
	RtmTokenResponse,
	SttSessionStartRequest,
	SttSessionStartResponse,
	SttSessionStopRequest,
} from "../domain";
import type {
	MobileViewerLinkRequest,
	MobileViewerLinkResponse,
	MobileViewerRtmTokenRequest,
	MobileViewerSessionRequest,
	MobileViewerSessionResponse,
} from "../mobile-viewer";

export class ApiError extends Error {
	errorCode?: string;

	constructor(message: string, errorCode?: string) {
		super(message);
		this.errorCode = errorCode;
	}
}

const readResponseJson = async (response: Response) => {
	const text = await response.text();
	if (!text) {
		return null;
	}

	try {
		return JSON.parse(text) as unknown;
	} catch {
		return null;
	}
};

const getResponseMessage = (data: unknown, fallback: string) => {
	if (
		typeof data === "object" &&
		data !== null &&
		"msg" in data &&
		typeof data.msg === "string"
	) {
		return data.msg;
	}

	return fallback;
};

const getResponseErrorCode = (data: unknown) => {
	if (
		typeof data === "object" &&
		data !== null &&
		"errorCode" in data &&
		typeof data.errorCode === "string"
	) {
		return data.errorCode;
	}

	return undefined;
};

const postJson = async <TResponse>(url: string, body: unknown) => {
	const response = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	const data = await readResponseJson(response);

	if (!response.ok) {
		throw new ApiError(
			getResponseMessage(data, `Request failed: ${url}`),
			getResponseErrorCode(data),
		);
	}

	return data as TResponse;
};

export const requestRtcToken = (body: RtcTokenRequest) =>
	postJson<RtcTokenResponse>("/api/rtc/token", body);

export const requestRtmToken = (body: { userId: string }) =>
	postJson<RtmTokenResponse>("/api/rtm/token", body);

export const requestStartSttSession = (body: SttSessionStartRequest) =>
	postJson<SttSessionStartResponse>("/api/stt-group/session/start", body);

export const requestStopSttSession = (body: SttSessionStopRequest) =>
	postJson<Record<string, unknown>>("/api/stt-group/session/stop", body);

export const requestSttSessionStatus = async (
	agentId: string,
	rtcEnvironment?: string,
) => {
	const response = await fetch(
		`/api/stt-group/session/status?agentId=${encodeURIComponent(agentId)}${rtcEnvironment ? `&rtcEnvironment=${encodeURIComponent(rtcEnvironment)}` : ""}`,
	);
	const data = await response.json();

	if (!response.ok) {
		throw new ApiError(
			typeof data?.msg === "string" ? data.msg : "Failed to load STT status",
			typeof data?.errorCode === "string" ? data.errorCode : undefined,
		);
	}

	return data as Record<string, unknown>;
};

export const requestMobileViewerLink = (
	body: Pick<MobileViewerLinkRequest, "channelName">,
) =>
	postJson<Pick<MobileViewerLinkResponse, "viewerUrl">>(
		"/api/mobile-viewer/link",
		body,
	);

export const requestMobileViewerSession = (body: MobileViewerSessionRequest) =>
	postJson<MobileViewerSessionResponse>("/api/mobile-viewer/session", body);

export const requestMobileViewerRtmToken = (
	body: MobileViewerRtmTokenRequest,
) => postJson<RtmTokenResponse>("/api/mobile-viewer/rtm-token", body);

export const requestMobileRoomAccess = (channelName: string) =>
	postJson<import("../mobile-viewer").MobileRoomAccess>(
		"/api/mobile-viewer/room",
		{ channelName },
	);
