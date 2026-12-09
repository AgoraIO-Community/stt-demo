export const PLUGIN_PROTOCOL_VERSION = 1;
export const PLUGIN_PORT_START = 17379;
export const PLUGIN_PORT_END = 17389;

export type PluginContentMode = "source" | "target" | "both";
export type PluginDisplayRows = 1 | 2 | 3 | "scroll";

export type PluginHelloMessage = {
	type: "hello";
	protocolVersion: 1;
	channelName: string;
	origin: string;
};

export type PluginHeartbeatMessage = {
	type: "heartbeat";
	protocolVersion: 1;
	channelName: string;
	sentAt: number;
};

export type PluginSessionSnapshotMessage = {
	type: "session:snapshot";
	protocolVersion: 1;
	channelName: string;
	sourceLanguages: string[];
	viewerLink?: { url: string; expiresAt: number };
	targetLanguages: string[];
	activeTargetLanguage?: string;
	contentMode: PluginContentMode;
	displayRows: PluginDisplayRows;
};

export type PluginCaptionUpsertMessage = {
	type: "caption:upsert";
	protocolVersion: 1;
	channelName: string;
	lineId: string;
	speaker: {
		uid: string;
		nickname: string;
		color: string;
		avatarText: string;
	};
	timestampMs: number;
	sourceText?: string;
	sourceLanguage?: string;
	translations: Record<string, string>;
	isFinal: boolean;
	sourceFinal?: boolean;
	translationFinals?: Record<string, boolean>;
};

export type PluginCaptionRemoveMessage = {
	type: "caption:remove";
	protocolVersion: 1;
	channelName: string;
	lineId: string;
};

export type PluginCaptionClearMessage = {
	type: "caption:clear";
	protocolVersion: 1;
	channelName: string;
	reason: "session-ended" | "channel-changed" | "manual";
};

export type PluginWebToDesktopMessage =
	| PluginHelloMessage
	| PluginHeartbeatMessage
	| PluginSessionSnapshotMessage
	| PluginCaptionUpsertMessage
	| PluginCaptionRemoveMessage
	| PluginCaptionClearMessage;

export type PluginErrorCode =
	| "origin_not_allowed"
	| "channel_mismatch"
	| "protocol_version_unsupported"
	| "invalid_message";

export type PluginAckMessage = {
	type: "ack";
	protocolVersion: 1;
	channelName: string;
	accepted: true;
};

export type PluginSettingsUpdateMessage = {
	type: "settings:update";
	protocolVersion: 1;
	channelName: string;
	activeTargetLanguage?: string;
	contentMode?: PluginContentMode;
};

export type PluginErrorMessage = {
	type: "error";
	protocolVersion: 1;
	channelName?: string;
	code: PluginErrorCode;
	message: string;
};

export type PluginDesktopToWebMessage =
	| PluginAckMessage
	| PluginSettingsUpdateMessage
	| PluginErrorMessage;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

const isTranslations = (value: unknown): value is Record<string, string> =>
	isRecord(value) &&
	Object.values(value).every((item) => typeof item === "string");

const isContentMode = (value: unknown): value is PluginContentMode =>
	value === "source" || value === "target" || value === "both";

const isDisplayRows = (value: unknown): value is PluginDisplayRows =>
	value === 1 || value === 2 || value === 3 || value === "scroll";

const hasBaseShape = (
	value: Record<string, unknown>,
): value is Record<string, unknown> & {
	type: string;
	protocolVersion: 1;
	channelName: string;
} =>
	value.protocolVersion === PLUGIN_PROTOCOL_VERSION &&
	typeof value.type === "string" &&
	typeof value.channelName === "string";

export const parsePluginMessage = (
	value: unknown,
): PluginWebToDesktopMessage | null => {
	if (!isRecord(value) || !hasBaseShape(value)) {
		return null;
	}

	switch (value.type) {
		case "hello":
			if (typeof value.origin !== "string") {
				return null;
			}
			return value as PluginHelloMessage;
		case "heartbeat":
			if (typeof value.sentAt !== "number") {
				return null;
			}
			return value as PluginHeartbeatMessage;
		case "session:snapshot":
			if (
				!isStringArray(value.sourceLanguages) ||
				(value.viewerLink !== undefined &&
					(!isRecord(value.viewerLink) ||
						typeof value.viewerLink.url !== "string" ||
						typeof value.viewerLink.expiresAt !== "number" ||
						!Number.isFinite(value.viewerLink.expiresAt))) ||
				!isStringArray(value.targetLanguages) ||
				(value.activeTargetLanguage !== undefined &&
					typeof value.activeTargetLanguage !== "string") ||
				!isContentMode(value.contentMode) ||
				!isDisplayRows(value.displayRows)
			) {
				return null;
			}
			return value as PluginSessionSnapshotMessage;
		case "caption:upsert":
			if (
				typeof value.lineId !== "string" ||
				!isRecord(value.speaker) ||
				typeof value.speaker.uid !== "string" ||
				typeof value.speaker.nickname !== "string" ||
				typeof value.speaker.color !== "string" ||
				typeof value.speaker.avatarText !== "string" ||
				typeof value.timestampMs !== "number" ||
				(value.sourceLanguage !== undefined &&
					typeof value.sourceLanguage !== "string") ||
				(value.sourceText !== undefined &&
					typeof value.sourceText !== "string") ||
				!isTranslations(value.translations) ||
				typeof value.isFinal !== "boolean" ||
				(value.sourceFinal !== undefined &&
					typeof value.sourceFinal !== "boolean") ||
				(value.translationFinals !== undefined &&
					(!isRecord(value.translationFinals) ||
						!Object.values(value.translationFinals).every(
							(final) => typeof final === "boolean",
						)))
			) {
				return null;
			}
			return value as PluginCaptionUpsertMessage;
		case "caption:remove":
			if (typeof value.lineId !== "string" || value.lineId.length === 0) {
				return null;
			}
			return value as PluginCaptionRemoveMessage;
		case "caption:clear":
			if (
				value.reason !== "session-ended" &&
				value.reason !== "channel-changed" &&
				value.reason !== "manual"
			) {
				return null;
			}
			return value as PluginCaptionClearMessage;
		default:
			return null;
	}
};
