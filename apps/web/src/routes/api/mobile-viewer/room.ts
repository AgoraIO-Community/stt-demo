import { createFileRoute } from "@tanstack/react-router";
import { createMobileRoomAccess } from "#/lib/stt-group/server/mobile-room";
export const Route = createFileRoute("/api/mobile-viewer/room")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					const body = await request.json();
					return Response.json(
						await createMobileRoomAccess(body?.channelName),
						{ headers: { "Cache-Control": "no-store" } },
					);
				} catch (error) {
					const code =
						error instanceof Error &&
						["INVALID_ROOM", "ROOM_UNAVAILABLE", "ROOM_CONFLICT"].includes(
							error.message,
						)
							? error.message
							: "ROOM_LOOKUP_FAILED";
					return Response.json(
						{ code: 1, errorCode: code, msg: code },
						{ status: code === "ROOM_LOOKUP_FAILED" ? 503 : 400 },
					);
				}
			},
		},
	},
});
