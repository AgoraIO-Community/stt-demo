import AgoraAccessToken from "agora-access-token";
import {
	type AgoraRuntimeConfig,
	getRtcAgoraTokenConfig,
	getRtmAgoraTokenConfig,
} from "./env";

const { RtcRole, RtcTokenBuilder, RtmRole, RtmTokenBuilder } = AgoraAccessToken;

const TOKEN_TTL_SECONDS = 24 * 60 * 60;

const getPrivilegeExpireTs = () =>
	Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;

export const createRtcToken = ({
	channelName,
	uid,
	config = getRtcAgoraTokenConfig(),
	viewer = false,
}: {
	channelName: string;
	uid: string;
	config?: AgoraRuntimeConfig;
	viewer?: boolean;
}) => {
	const { appId, appCertificate, usesDynamicToken } = config;
	const numericUid = Number(uid);
	if (!Number.isInteger(numericUid) || numericUid < 0) {
		throw new Error("RTC uid must be a numeric string");
	}

	if (!usesDynamicToken) {
		return { appId, token: null, uid };
	}

	const token = RtcTokenBuilder.buildTokenWithUid(
		appId,
		appCertificate,
		channelName,
		numericUid,
		viewer ? RtcRole.SUBSCRIBER : RtcRole.PUBLISHER,
		getPrivilegeExpireTs(),
	);

	return { appId, token, uid };
};

export const createRtmToken = ({
	userId,
	ttlSeconds = TOKEN_TTL_SECONDS,
}: {
	userId: string;
	ttlSeconds?: number;
}) => {
	const { appId, appCertificate, usesDynamicToken } = getRtmAgoraTokenConfig();
	if (!usesDynamicToken) {
		return { appId, token: null, userId };
	}

	const token = RtmTokenBuilder.buildToken(
		appId,
		appCertificate,
		userId,
		RtmRole.Rtm_User,
		Math.floor(Date.now() / 1000) +
			Math.min(TOKEN_TTL_SECONDS, Math.max(1, ttlSeconds)),
	);

	return { appId, token, userId };
};
