import { createFileRoute } from "@tanstack/react-router";
import { ERROR_CODES } from "#/lib/i18n";
import type { MobileViewerSessionRequest } from "#/lib/stt-group";
import {
	checkMobileViewerSession,
	createMobileViewerSession,
	exchangeMobileRoomDescriptor,
} from "#/lib/stt-group/server/mobile-viewer";

export const Route = createFileRoute("/api/mobile-viewer/session")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					const body = (await request.json()) as MobileViewerSessionRequest;
					const data = body.descriptor
						? await exchangeMobileRoomDescriptor({
								descriptor: body.descriptor,
								channelName: body.channelName ?? "",
								viewerToken: body.viewerToken,
							})
						: body.checkOnly
							? await checkMobileViewerSession(body.viewerToken ?? "")
							: await createMobileViewerSession({
									viewerToken: body.viewerToken ?? "",
								});
					return Response.json(data, {
						headers: { "Cache-Control": "no-store" },
					});
				} catch (error) {
					const message =
						error instanceof Error ? error.message : "viewer session failed";
					const errorCode = [
						"ROOM_UNAVAILABLE",
						"ROOM_CONFLICT",
						"ROOM_NOT_READY",
					].includes(message)
						? message
						: message === "链接无效或已过期"
							? ERROR_CODES.VIEWER_LINK_INVALID
							: message === "房间字幕已结束"
								? ERROR_CODES.ROOM_ENDED
								: ERROR_CODES.VIEWER_SESSION_FAILED;
					const status =
						errorCode === ERROR_CODES.VIEWER_SESSION_FAILED ? 500 : 400;
					return Response.json(
						{ code: 1, errorCode, msg: message },
						{ status },
					);
				}
			},
		},
	},
});
