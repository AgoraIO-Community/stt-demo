import { createFileRoute } from "@tanstack/react-router";
import { isValidChannelName } from "#/lib/stt-group";
import { resolveMobileViewerOrigin } from "#/lib/stt-group/server/env";

export const Route = createFileRoute("/api/mobile-viewer/link")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					const body = await request.json();
					if (
						typeof body.channelName !== "string" ||
						!isValidChannelName(body.channelName)
					)
						throw new Error("Invalid channelName");
					const requestOrigin = resolveMobileViewerOrigin(
						new URL(request.url).origin,
					);
					return Response.json({
						viewerUrl: `${requestOrigin}/mobile?channelName=${encodeURIComponent(body.channelName.trim())}`,
					});
				} catch (error) {
					return Response.json(
						{
							code: 1,
							msg:
								error instanceof Error ? error.message : "viewer link failed",
						},
						{ status: 400 },
					);
				}
			},
		},
	},
});
