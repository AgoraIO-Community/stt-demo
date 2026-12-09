import { createHumanUid, isValidChannelName } from "../domain";
import { getRtcProjectKeys, getSttProjectConfig } from "./projects";
import { listRunningSttAgents } from "./stt-rest";
import { createRtmToken } from "./tokens";

export const createMobileRoomAccess = async (
	channelName: unknown,
	dependencies = { listRunningSttAgents, createRtmToken },
) => {
	if (typeof channelName !== "string" || !isValidChannelName(channelName))
		throw new Error("INVALID_ROOM");
	const channel = channelName.trim();
	const results = await Promise.allSettled(
		getRtcProjectKeys().map((key) =>
			dependencies.listRunningSttAgents(channel, getSttProjectConfig(key)),
		),
	);
	const agentIds = results.flatMap((result) =>
		result.status === "fulfilled" ? result.value : [],
	);
	if (
		!agentIds.length &&
		results.some((result) => result.status === "rejected")
	)
		throw new Error("ROOM_LOOKUP_FAILED");
	if (!agentIds.length) throw new Error("ROOM_UNAVAILABLE");
	if (agentIds.length > 1) throw new Error("ROOM_CONFLICT");
	return {
		...dependencies.createRtmToken({
			userId: createHumanUid(),
			ttlSeconds: 60,
		}),
		channelName: channel,
		agentIds,
	};
};
