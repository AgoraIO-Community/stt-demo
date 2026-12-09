import type {
	SubtitleMessageFormat,
	SubtitleRenderMode,
} from "#/lib/stt-group/caption-types";
import type { LanguageCode } from "./languages";

export type MobileViewerTokenPayload = {
	channelName: string;
	sessionId: string;
	agentId: string;
	pubBotUid: string;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	subtitleRenderMode: SubtitleRenderMode;
	subtitleMessageFormat: SubtitleMessageFormat;
	brandName?: string;
	brandLogoUrl?: string | null;
	iat: number;
	exp: number;
	viewerUid?: string;
	appId?: string;
};

export type MobileViewerConfiguration = Pick<
	MobileViewerTokenPayload,
	"subtitleRenderMode" | "subtitleMessageFormat" | "brandName" | "brandLogoUrl"
>;

export type MobileRoomDescriptor = Omit<
	MobileViewerTokenPayload,
	"iat" | "exp" | "viewerUid"
> & {
	appId: string;
	environment: string;
	purpose: "room-viewer-config";
	version: 1;
};

export type MobileViewerLinkRequest = {
	channelName: string;
	sessionId: string;
	agentId: string;
	pubBotUid: string;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	subtitleRenderMode: SubtitleRenderMode;
	subtitleMessageFormat: SubtitleMessageFormat;
	brandName?: string;
	brandLogoUrl?: string | null;
};

export type MobileViewerLinkResponse = {
	viewerToken: string;
	viewerUrl: string;
	expiresAt: number;
};

export type MobileViewerSessionRequest = {
	viewerToken?: string;
	descriptor?: string;
	channelName?: string;
	checkOnly?: boolean;
};

export type MobileViewerRtmTokenRequest = {
	viewerToken: string;
	userId: string;
};

export type MobileViewerSessionResponse = {
	appId: string;
	channelName: string;
	uid: string;
	token: string | null;
	pubBotUid: string;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	subtitleRenderMode: SubtitleRenderMode;
	subtitleMessageFormat: SubtitleMessageFormat;
	brandName?: string;
	brandLogoUrl?: string | null;
	sessionId: string;
	expiresAt: number;
	viewerToken?: string;
};

export type MobileViewerPageState =
	| "connecting"
	| "live"
	| "reconnecting"
	| "expired"
	| "ended"
	| "error";

export type MobileRoomAccess = import("./domain").RtmTokenResponse & {
	channelName: string;
	agentIds: string[];
};
