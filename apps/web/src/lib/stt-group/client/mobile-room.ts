import { requestMobileRoomAccess, requestMobileViewerSession } from "./api";
export async function resolveMobileRoomSession(
	channelName: string,
	viewerToken?: string,
) {
	const access = await requestMobileRoomAccess(channelName);
	const { readMobileRoomViewerDescriptor } = await import("./rtm-client");
	const descriptor = await readMobileRoomViewerDescriptor(access);
	const session = await requestMobileViewerSession({
		descriptor,
		channelName,
		viewerToken,
	});
	if (!session.viewerToken || session.channelName !== channelName)
		throw new Error("ROOM_UNAVAILABLE");
	return {
		descriptor,
		session: { ...session, viewerToken: session.viewerToken },
	};
}

export async function findMobileRoomViewerToken(channelName: string) {
	const { session } = await resolveMobileRoomSession(channelName);
	if (!session.viewerToken || session.channelName !== channelName)
		throw new Error("ROOM_UNAVAILABLE");
	return session.viewerToken;
}
