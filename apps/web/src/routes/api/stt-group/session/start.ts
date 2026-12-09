import { createFileRoute } from "@tanstack/react-router";
import {
	getKeywordsValidationMessage,
	isValidChannelName,
	type SttSessionStartRequest,
	validateKeywordsValue,
	validateLanguageSelection,
} from "#/lib/stt-group";
import { getMobileViewerServerConfig } from "#/lib/stt-group/server/env";
import { createMobileRoomDescriptor } from "#/lib/stt-group/server/mobile-viewer";
import { getSttProjectConfig } from "#/lib/stt-group/server/projects";
import { startSttSession } from "#/lib/stt-group/server/stt-rest";

export const Route = createFileRoute("/api/stt-group/session/start")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				try {
					const body =
						(await request.json()) as Partial<SttSessionStartRequest>;

					if (!body.channelName || !isValidChannelName(body.channelName)) {
						return Response.json(
							{ code: 1, msg: "Invalid request: channelName is required" },
							{ status: 400 },
						);
					}

					if (!body.controllerUserId || !body.controllerName) {
						return Response.json(
							{ code: 1, msg: "Invalid request: controller identity missing" },
							{ status: 400 },
						);
					}

					const languageValidation = validateLanguageSelection({
						recognitionMode: body.recognitionMode ?? "auto",
						sourceLanguages: body.sourceLanguages ?? [],
						targetLanguages: body.targetLanguages ?? [],
					});
					if (!languageValidation.ok) {
						return Response.json(
							{ code: 1, msg: languageValidation.message },
							{ status: 400 },
						);
					}
					const keywordsValidation =
						body.keywords === undefined
							? undefined
							: validateKeywordsValue(body.keywords);
					if (keywordsValidation && !keywordsValidation.ok) {
						throw new Error(
							getKeywordsValidationMessage(keywordsValidation.code),
						);
					}
					const config = getSttProjectConfig(body.rtcEnvironment);
					getMobileViewerServerConfig();
					const viewer = body.viewerConfiguration;

					const result = await startSttSession(
						{
							channelName: body.channelName,
							controllerUserId: body.controllerUserId,
							controllerName: body.controllerName,
							recognitionMode: languageValidation.selection.recognitionMode,
							sourceLanguages: languageValidation.selection.sourceLanguages,
							targetLanguages: languageValidation.selection.targetLanguages,
							keywords:
								keywordsValidation?.ok === true
									? keywordsValidation.keywords
									: undefined,
						},
						config,
					);

					const viewerDescriptor = createMobileRoomDescriptor({
						appId: result.appId,
						channelName: body.channelName,
						sessionId: result.sessionId,
						agentId: result.agentId,
						pubBotUid: result.pubBotUid,
						sourceLanguages: result.sourceLanguages,
						targetLanguages: result.targetLanguages,
						subtitleRenderMode: "append",
						subtitleMessageFormat: "pb",
						brandName:
							typeof viewer?.brandName === "string"
								? viewer.brandName.slice(0, 200)
								: undefined,
						brandLogoUrl:
							typeof viewer?.brandLogoUrl === "string" &&
							viewer.brandLogoUrl.length < 2000
								? viewer.brandLogoUrl
								: null,
					});
					return Response.json({ ...result, viewerDescriptor });
				} catch (error) {
					return Response.json(
						{
							code: 1,
							msg: error instanceof Error ? error.message : "STT start failed",
						},
						{ status: 400 },
					);
				}
			},
		},
	},
});
