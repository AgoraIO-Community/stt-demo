import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { AccessOverlays } from "#/components/stt-group/access-overlays";
import { ControlDock } from "#/components/stt-group/control-dock";
import { ParticipantsPanel } from "#/components/stt-group/participants-panel";
import {
	PrestartPanel,
	type PrestartRecognitionMode,
} from "#/components/stt-group/prestart-panel";
import { ProductShell } from "#/components/stt-group/product-shell";
import {
	type SubtitleDisplayMode,
	SubtitleStage,
} from "#/components/stt-group/subtitle-stage";
import {
	type AppIdentity,
	fetchAuthSession,
	redirectToAuthLogout,
} from "#/lib/auth";
import { useLocale, useT } from "#/lib/i18n";
import type { SubtitleLine } from "#/lib/stt-group";
import {
	assertControllerCanStop,
	type BrandSettings,
	buildStartedRoomMetadata,
	createBrandSettings,
	createDefaultChannelName,
	createHumanUid,
	DEFAULT_EXPERIENCE_SECONDS,
	DEFAULT_TARGET_LANGUAGES,
	emptyRoomMetadata,
	getDefaultBrandSettings,
	isSupportedLogoFile,
	isValidChannelName,
	type LanguageCode,
	projectPluginSubtitleLines,
	type RecognitionMode,
	readBrandSettings,
	readKeywordsOverride,
	reduceSubtitleMessage,
	resolveSourceLanguagesForRecognitionModeChange,
	type SttRoomCloseReason,
	type SttRoomMember,
	type SttRoomMetadata,
	type ValidRoomLanguageSelection,
	validateLanguageSelection,
	writeBrandSettings,
	writeKeywordsOverride,
} from "#/lib/stt-group";
import {
	requestMobileViewerLink,
	requestRtcToken,
	requestRtmToken,
	requestStartSttSession,
	requestStopSttSession,
	requestSttSessionStatus,
} from "#/lib/stt-group/client/api";
import {
	captureMediaAudio,
	MediaAudioError,
	stopMediaAudio,
} from "#/lib/stt-group/client/media-audio";
import {
	type CaptionPluginBridge,
	createCaptionPluginBridge,
	type PluginBridgeStatus,
	type PluginBridgeStatusSnapshot,
} from "#/lib/stt-group/client/plugin-bridge";
import {
	buildPluginCaptionUpdates,
	getPluginCaptionInvalidations,
	toPluginCaptionPayload,
} from "#/lib/stt-group/client/plugin-payload";
import type {
	GroupRtcSession,
	LocalCameraPreviewSession,
	MediaDeviceOption,
	RemoteRtcUser,
} from "#/lib/stt-group/client/rtc-client";
import type { GroupRtmSession } from "#/lib/stt-group/client/rtm-client";
import { useMediaDeviceController } from "#/lib/stt-group/client/use-media-device-controller";
import { useRoomExperienceLimit } from "#/lib/stt-group/client/use-room-experience-limit";

export const Route = createFileRoute("/app")({ component: AppRoute });

type PrestartFormCheckMessages = {
	invalidChannelName: string;
	selectSourceLanguage: string;
	selectTargetLanguage: string;
};

type PrestartFormCheckInput = {
	mode: "create" | "join";
	channelName: string;
	recognitionMode: RecognitionMode;
	sourceLanguages: LanguageCode[];
	targetLanguages: LanguageCode[];
	messages: PrestartFormCheckMessages;
};

type PrestartFormCheck =
	| {
			ok: true;
			mode: "create";
			message: null;
			languageSelection: ValidRoomLanguageSelection;
	  }
	| {
			ok: true;
			mode: "join";
			message: null;
			languageSelection: null;
	  }
	| {
			ok: false;
			message: string;
			languageSelection: null;
	  };

export const buildPrestartFormCheck = ({
	mode,
	channelName,
	recognitionMode,
	sourceLanguages,
	targetLanguages,
	messages,
}: PrestartFormCheckInput): PrestartFormCheck => {
	if (!isValidChannelName(channelName.trim())) {
		return {
			ok: false,
			message: messages.invalidChannelName,
			languageSelection: null,
		};
	}

	if (mode === "join") {
		return {
			ok: true,
			mode: "join",
			message: null,
			languageSelection: null,
		};
	}

	if (recognitionMode !== "auto" && sourceLanguages.length < 1) {
		return {
			ok: false,
			message: messages.selectSourceLanguage,
			languageSelection: null,
		};
	}

	if (targetLanguages.length < 1) {
		return {
			ok: false,
			message: messages.selectTargetLanguage,
			languageSelection: null,
		};
	}

	const languageValidation = validateLanguageSelection({
		recognitionMode,
		sourceLanguages,
		targetLanguages,
	});
	if (!languageValidation.ok) {
		return {
			ok: false,
			message: languageValidation.message,
			languageSelection: null,
		};
	}

	return {
		ok: true,
		mode: "create",
		message: null,
		languageSelection: languageValidation.selection,
	};
};

export const buildKeywordsForStart = (
	keywordsOverride: string[] | undefined,
) => (keywordsOverride === undefined ? {} : { keywords: keywordsOverride });

type PrestartRoomAction =
	| { kind: "start"; languageSelection: ValidRoomLanguageSelection }
	| { kind: "reuse" }
	| { kind: "reject"; message: string };

export const resolvePrestartRoomAction = ({
	mode,
	metadata,
	formCheck,
	roomNotStartedMessage,
}: {
	mode: "create" | "join";
	metadata: SttRoomMetadata;
	formCheck: PrestartFormCheck;
	roomNotStartedMessage: string;
}): PrestartRoomAction => {
	if (!formCheck.ok) {
		return { kind: "reject", message: formCheck.message };
	}

	if (mode === "join") {
		if (metadata.status === "start" || metadata.status === "starting") {
			return { kind: "reuse" };
		}
		return { kind: "reject", message: roomNotStartedMessage };
	}

	if (
		(metadata.status === "end" || metadata.status === "error") &&
		formCheck.mode === "create"
	) {
		return {
			kind: "start",
			languageSelection: formCheck.languageSelection,
		};
	}

	return { kind: "reuse" };
};

const getDefaultNickname = (
	displayName: string,
	defaultDemoNickname: string,
) => {
	const trimmed = displayName.trim();
	if (/^用户[0-9a-z]+$/i.test(trimmed)) {
		return defaultDemoNickname;
	}
	return trimmed;
};

const normalizeDeviceLabel = ({
	label,
	fallback,
}: {
	label: string;
	fallback: string;
}) => {
	const trimmed = label.trim();
	if (!trimmed || /^(microphone|camera)\s+\d+$/i.test(trimmed)) {
		return fallback;
	}
	return trimmed;
};

const getAvatarLabel = (displayName: string) => {
	const trimmed = displayName.trim();
	if (!trimmed) {
		return "ME";
	}
	if (/^[A-Za-z]/.test(trimmed)) {
		return trimmed.slice(0, 2).toUpperCase();
	}
	return trimmed.slice(0, 1);
};

const getAvatarTitle = (displayName: string) => {
	const trimmed = displayName.trim();
	if (!trimmed) {
		return "ME";
	}
	if (/^\d/.test(trimmed)) {
		return trimmed.slice(0, 1);
	}
	return getAvatarLabel(trimmed);
};

const getAvatarDisplayText = (displayName: string) => {
	const trimmed = displayName.trim();
	if (!trimmed) {
		return "ME";
	}
	return trimmed.slice(0, 1);
};

const PRESTART_NICKNAME_STORAGE_KEY = "stt-demo.prestart-nickname";

type PrestartNicknameCache = {
	version: 1;
	identityKey: string;
	value: string;
	userEdited: boolean;
};

type ParsedPrestartNicknameCache =
	| PrestartNicknameCache
	| {
			version: 0;
			identityKey: null;
			value: string;
			userEdited: true;
	  };

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

export const buildIdentityKey = (identity: AppIdentity) =>
	`${identity.authMode}:${identity.userId}`;

export const isGuestDefaultNickname = (value: string) =>
	/^体验用户\s+[A-F0-9]{4}$/.test(value.trim());

export const parsePrestartNicknameCache = (
	rawValue: string | null,
): ParsedPrestartNicknameCache | null => {
	if (rawValue === null) {
		return null;
	}

	try {
		const parsed = JSON.parse(rawValue) as unknown;
		if (
			isRecord(parsed) &&
			parsed.version === 1 &&
			typeof parsed.identityKey === "string" &&
			typeof parsed.value === "string" &&
			typeof parsed.userEdited === "boolean"
		) {
			return {
				version: 1,
				identityKey: parsed.identityKey,
				value: parsed.value,
				userEdited: parsed.userEdited,
			};
		}
	} catch {
		// Older versions stored the nickname directly as a plain string.
	}

	return {
		version: 0,
		identityKey: null,
		value: rawValue,
		userEdited: true,
	};
};

export const resolvePrestartNicknameState = ({
	cache,
	defaultNickname,
	identityKey,
}: {
	cache: ParsedPrestartNicknameCache | null;
	defaultNickname: string;
	identityKey: string;
}): PrestartNicknameCache => {
	if (!cache) {
		return {
			version: 1,
			identityKey,
			value: defaultNickname,
			userEdited: false,
		};
	}

	if (cache.identityKey === identityKey) {
		return {
			version: 1,
			identityKey,
			value: cache.userEdited ? cache.value : defaultNickname,
			userEdited: cache.userEdited,
		};
	}

	if (cache.identityKey === null && !isGuestDefaultNickname(cache.value)) {
		return {
			version: 1,
			identityKey,
			value: cache.value,
			userEdited: true,
		};
	}

	return {
		version: 1,
		identityKey,
		value: defaultNickname,
		userEdited: false,
	};
};

const formatTime = (value: number, locale: string) =>
	new Intl.DateTimeFormat(locale, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
	}).format(value);

const formatCountdown = (startedAt?: number) => {
	if (!startedAt) {
		const minutes = Math.floor(DEFAULT_EXPERIENCE_SECONDS / 60);
		const seconds = DEFAULT_EXPERIENCE_SECONDS % 60;
		return `${minutes.toString().padStart(2, "0")}:${seconds
			.toString()
			.padStart(2, "0")}`;
	}

	const elapsedSeconds = Math.max(
		0,
		Math.floor((Date.now() - startedAt) / 1000),
	);
	const remainingSeconds = Math.max(
		0,
		DEFAULT_EXPERIENCE_SECONDS - elapsedSeconds,
	);
	const minutes = Math.floor(remainingSeconds / 60);
	const seconds = remainingSeconds % 60;
	return `${minutes.toString().padStart(2, "0")}:${seconds
		.toString()
		.padStart(2, "0")}`;
};

const getPluginBridgeStatusLabel = (
	status: PluginBridgeStatusSnapshot,
	t: ReturnType<typeof useT>,
) => {
	const statusLabelMap: Record<PluginBridgeStatus, string> = {
		idle: t("overlays.pluginStatusIdle"),
		disabled: t("overlays.pluginStatusDisabled"),
		connecting: t("overlays.pluginStatusConnecting"),
		connected: t("overlays.pluginStatusConnected"),
		reconnecting: t("overlays.pluginStatusReconnecting"),
		stopped: t("overlays.pluginStatusStopped"),
	};
	const baseLabel = statusLabelMap[status.status];
	return status.port
		? t("overlays.pluginStatusWithPort", {
				status: baseLabel,
				port: status.port.toString(),
			})
		: baseLabel;
};

function AppRoute() {
	const t = useT();
	const { locale } = useLocale();
	const presetsAvailable = import.meta.env.VITE_LOCALE !== "zh-CN";
	const [vendorQx, setVendorQx] = React.useState(false);
	React.useEffect(() => {
		try {
			setVendorQx(
				presetsAvailable &&
					localStorage.getItem("stt-demo.app-id-preset") === "vendor-qx",
			);
		} catch {
			/* Storage may be unavailable in private browsing. */
		}
	}, []);
	function changeVendorQx(enabled: boolean) {
		setVendorQx(enabled);
		try {
			if (enabled) localStorage.setItem("stt-demo.app-id-preset", "vendor-qx");
			else localStorage.removeItem("stt-demo.app-id-preset");
		} catch {
			/* Keep the current selection for this page. */
		}
	}
	const mediaDeviceController = useMediaDeviceController();
	const demoNickname = t("branding.demoNickname");
	const [identity, setIdentity] = React.useState<AppIdentity | null>(null);
	const [authLoading, setAuthLoading] = React.useState(true);
	const [roomJoined, setRoomJoined] = React.useState(false);
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string | null>(null);
	const [channelName, setChannelName] = React.useState("");
	const [prestartMode, setPrestartMode] = React.useState<"create" | "join">(
		"create",
	);
	const [nickname, setNickname] = React.useState("");
	const [nicknameIdentityKey, setNicknameIdentityKey] = React.useState<
		string | null
	>(null);
	const [nicknameUserEdited, setNicknameUserEdited] = React.useState(false);
	const [nicknameCacheHydrated, setNicknameCacheHydrated] =
		React.useState(false);
	const [recognitionMode, setRecognitionMode] =
		React.useState<RecognitionMode>("auto");
	const [prestartRecognitionMode, setPrestartRecognitionMode] =
		React.useState<PrestartRecognitionMode>("auto");
	const [sourceLanguages, setSourceLanguages] = React.useState<LanguageCode[]>(
		[],
	);
	const [targetLanguages, setTargetLanguages] = React.useState<LanguageCode[]>([
		DEFAULT_TARGET_LANGUAGES[0] ?? "en-US",
	]);
	const [activeTargetLanguage, setActiveTargetLanguage] =
		React.useState<LanguageCode>(DEFAULT_TARGET_LANGUAGES[0] ?? "en-US");
	const [metadata, setMetadata] =
		React.useState<SttRoomMetadata>(emptyRoomMetadata);
	const [members, setMembers] = React.useState<SttRoomMember[]>([]);
	const [remoteRtcUsers, setRemoteRtcUsers] = React.useState<RemoteRtcUser[]>(
		[],
	);
	const [subtitles, setSubtitles] = React.useState<SubtitleLine[]>([]);
	const [microphoneMuted, setMicrophoneMuted] = React.useState(true);
	const [mediaAudioEnabled, setMediaAudioEnabled] = React.useState(true);
	const [mediaAudioActive, setMediaAudioActive] = React.useState(false);
	const mediaAudioStreamRef = React.useRef<MediaStream | null>(null);
	const mediaAudioMessage = (error: unknown) => {
		if (error instanceof Error && error.name === "RtmLockReleaseError")
			return t("errors.roomLockRecoveryRequired");
		if (error instanceof Error && error.name === "RtmLockTimeoutError")
			return t("errors.roomBusy");
		if (error instanceof MediaAudioError)
			return t(
				error.code === "unsupported"
					? "mediaAudio.unsupported"
					: "mediaAudio.noAudio",
			);
		if (error instanceof Error && error.name === "NotAllowedError")
			return t("mediaAudio.cancelled");
		return error instanceof Error ? error.message : t("mediaAudio.noAudio");
	};
	const [mediaError, setMediaError] = React.useState<string | null>(null);
	const [cameraEnabled, setCameraEnabled] = React.useState(false);
	const [prestartMicrophoneReady, setPrestartMicrophoneReady] =
		React.useState(false);
	const [cameraDevices, setCameraDevices] = React.useState<MediaDeviceOption[]>(
		[],
	);
	const [selectedCameraDeviceId, setSelectedCameraDeviceId] =
		React.useState("");
	const selectedCameraDeviceIdRef = React.useRef("");
	const [mediaBusy, setMediaBusy] = React.useState(false);
	const [displayMode, setDisplayMode] =
		React.useState<SubtitleDisplayMode>("both");
	const [sidePanelVisible, setSidePanelVisible] = React.useState(true);
	const [activeOverlay, setActiveOverlay] = React.useState<
		| "plugin"
		| "qr"
		| "advanced"
		| "preset"
		| "skin-settings"
		| "confirm-apply"
		| "confirm-stop"
		| null
	>(null);
	const [viewerRoomKey, setViewerRoomKey] = React.useState("");
	const [viewerExpiresAt, setViewerExpiresAt] = React.useState(0);
	const [viewerUrl, setViewerUrl] = React.useState<string | null>(null);
	const [viewerLinkLoading, setViewerLinkLoading] = React.useState(false);
	const [viewerLinkError, setViewerLinkError] = React.useState<string | null>(
		null,
	);
	const [pluginBridgeStatus, setPluginBridgeStatus] =
		React.useState<PluginBridgeStatusSnapshot>({ status: "idle" });
	const [brandSettings, setBrandSettings] = React.useState<BrandSettings>(() =>
		getDefaultBrandSettings(locale),
	);
	const [draftBrandSettings, setDraftBrandSettings] =
		React.useState<BrandSettings>(() => getDefaultBrandSettings(locale));
	const [pendingLogoFile, setPendingLogoFile] = React.useState<File | null>(
		null,
	);
	const [brandingToast, setBrandingToast] = React.useState<string | null>(null);
	const [keywordsOverride, setKeywordsOverride] = React.useState<
		string[] | undefined
	>(undefined);
	const [keywordsToast, setKeywordsToast] = React.useState<string | null>(null);
	const [, setClockTick] = React.useState(Date.now());
	const uidRef = React.useRef(createHumanUid());
	const prestartNicknameCacheRef =
		React.useRef<ParsedPrestartNicknameCache | null>(null);
	const rtcSessionRef = React.useRef<GroupRtcSession | null>(null);
	const rtmSessionRef = React.useRef<GroupRtmSession | null>(null);
	const stopRequestRef = React.useRef<Promise<boolean> | null>(null);
	const pluginBridgeRef = React.useRef<CaptionPluginBridge | null>(null);
	const pluginCaptionCacheRef = React.useRef<Map<string, string>>(new Map());
	const localCameraPreviewRef = React.useRef<LocalCameraPreviewSession | null>(
		null,
	);
	const localVideoElementRef = React.useRef<HTMLDivElement | null>(null);
	const playLocalVideoIntoMountedElement = React.useCallback(() => {
		if (!cameraEnabled || !localVideoElementRef.current) {
			return;
		}
		if (rtcSessionRef.current) {
			rtcSessionRef.current.playLocalVideo(localVideoElementRef.current);
			return;
		}
		localCameraPreviewRef.current?.play(localVideoElementRef.current);
	}, [cameraEnabled]);
	const localVideoRef = React.useCallback(
		(element: HTMLDivElement | null) => {
			localVideoElementRef.current = element;
			playLocalVideoIntoMountedElement();
		},
		[playLocalVideoIntoMountedElement],
	);

	const leaveLocalRoom = React.useCallback(
		async (ended = false) => {
			const rtc = rtcSessionRef.current;
			const rtm = rtmSessionRef.current;
			const stream = mediaAudioStreamRef.current;
			const preview = localCameraPreviewRef.current;
			rtcSessionRef.current = null;
			rtmSessionRef.current = null;

			mediaAudioStreamRef.current = null;
			localCameraPreviewRef.current = null;
			if (ended) pluginBridgeRef.current?.clearCaptions("session-ended");
			pluginBridgeRef.current?.stop();
			pluginCaptionCacheRef.current.clear();
			stopMediaAudio(stream);
			preview?.close();
			mediaDeviceController.attachRtcSession(null);
			setRoomJoined(false);
			setMetadata(emptyRoomMetadata());
			setMembers([]);
			setRemoteRtcUsers([]);
			setSubtitles([]);
			setViewerUrl(null);
			setViewerRoomKey("");
			setViewerExpiresAt(0);
			setViewerLinkLoading(false);
			setMediaAudioActive(false);
			setCameraEnabled(false);
			setPrestartMicrophoneReady(false);
			setActiveOverlay(null);
			const results = await Promise.allSettled([rtc?.leave(), rtm?.leave()]);
			const failure = results.find((result) => result.status === "rejected");
			if (failure?.status === "rejected") throw failure.reason;
		},
		[mediaDeviceController.attachRtcSession],
	);

	React.useEffect(() => {
		document.body.dataset.page = "product";
		return () => {
			delete document.body.dataset.page;
		};
	}, []);

	const syncAvailableCameras = React.useCallback(async () => {
		const { listAvailableMediaDevices } = await import(
			"#/lib/stt-group/client/rtc-client"
		);
		const { cameras } = await listAvailableMediaDevices();
		const normalizedCameras = cameras.map((device) => ({
			...device,
			label: normalizeDeviceLabel({
				label: device.label,
				fallback: t("prestart.defaultCameraName"),
			}),
		}));
		const cameraDeviceId = normalizedCameras.some(
			(device) => device.deviceId === selectedCameraDeviceIdRef.current,
		)
			? selectedCameraDeviceIdRef.current
			: (normalizedCameras[0]?.deviceId ?? "");

		selectedCameraDeviceIdRef.current = cameraDeviceId;
		setCameraDevices(normalizedCameras);
		setSelectedCameraDeviceId(cameraDeviceId);
	}, [t]);

	React.useEffect(() => {
		let isMounted = true;

		const loadUser = async () => {
			try {
				const response = await fetchAuthSession();
				if (isMounted) {
					setIdentity(response?.data ?? null);
				}
			} catch {
				if (isMounted) {
					setIdentity(null);
				}
			} finally {
				if (isMounted) {
					setAuthLoading(false);
				}
			}
		};

		void loadUser();

		return () => {
			isMounted = false;
		};
	}, []);

	React.useEffect(() => {
		if (authLoading || identity) {
			return;
		}

		window.location.replace("/");
	}, [authLoading, identity]);

	React.useEffect(() => {
		const nextBrandSettings = readBrandSettings(locale);
		setBrandSettings(nextBrandSettings);
		setDraftBrandSettings(nextBrandSettings);
	}, [locale]);

	React.useEffect(() => {
		setKeywordsOverride(readKeywordsOverride());
	}, []);

	React.useEffect(() => {
		if (roomJoined) {
			return;
		}

		uidRef.current = createHumanUid();
		if (prestartMode === "join") {
			setChannelName("");
			return;
		}

		setChannelName((current) => current || createDefaultChannelName());
	}, [prestartMode, roomJoined]);

	React.useEffect(() => {
		if (typeof window === "undefined") {
			return;
		}

		prestartNicknameCacheRef.current = parsePrestartNicknameCache(
			window.localStorage.getItem(PRESTART_NICKNAME_STORAGE_KEY),
		);
		setNicknameCacheHydrated(true);
	}, []);

	React.useEffect(() => {
		if (
			typeof window === "undefined" ||
			!nicknameCacheHydrated ||
			!nicknameIdentityKey
		) {
			return;
		}

		const nextCache: PrestartNicknameCache = {
			version: 1,
			identityKey: nicknameIdentityKey,
			value: nickname,
			userEdited: nicknameUserEdited,
		};
		prestartNicknameCacheRef.current = nextCache;
		window.localStorage.setItem(
			PRESTART_NICKNAME_STORAGE_KEY,
			JSON.stringify(nextCache),
		);
	}, [
		nickname,
		nicknameCacheHydrated,
		nicknameIdentityKey,
		nicknameUserEdited,
	]);

	React.useEffect(() => {
		writeBrandSettings(createBrandSettings(brandSettings, locale));
	}, [brandSettings, locale]);

	React.useEffect(() => {
		const bridge = createCaptionPluginBridge({
			onStatusChange: setPluginBridgeStatus,
		});
		pluginBridgeRef.current = bridge;
		return () => {
			bridge.stop();
			pluginBridgeRef.current = null;
			pluginCaptionCacheRef.current.clear();
		};
	}, []);

	React.useEffect(() => {
		if (!brandingToast) {
			return;
		}
		const timeoutId = window.setTimeout(() => setBrandingToast(null), 2200);
		return () => window.clearTimeout(timeoutId);
	}, [brandingToast]);

	React.useEffect(() => {
		if (!keywordsToast) {
			return;
		}
		const timeoutId = window.setTimeout(() => setKeywordsToast(null), 2200);
		return () => window.clearTimeout(timeoutId);
	}, [keywordsToast]);

	React.useEffect(() => {
		rtcSessionRef.current?.setPubBotUid(metadata.pubBotUid);
	}, [metadata.pubBotUid]);

	React.useEffect(() => {
		if (
			metadata.recognitionMode &&
			metadata.sourceLanguages?.length &&
			metadata.targetLanguages?.length
		) {
			setRecognitionMode(metadata.recognitionMode);
			setPrestartRecognitionMode(metadata.recognitionMode);
			setSourceLanguages(metadata.sourceLanguages);
			setTargetLanguages(metadata.targetLanguages);
		}
	}, [
		metadata.recognitionMode,
		metadata.sourceLanguages,
		metadata.targetLanguages,
	]);

	React.useEffect(() => {
		if (targetLanguages.includes(activeTargetLanguage)) {
			return;
		}
		setActiveTargetLanguage(targetLanguages[0] ?? DEFAULT_TARGET_LANGUAGES[0]);
	}, [activeTargetLanguage, targetLanguages]);

	React.useEffect(() => {
		if (prestartMode === "join") {
			setChannelName("");
			return;
		}

		setChannelName((current) => current || createDefaultChannelName());
	}, [prestartMode]);

	React.useEffect(() => {
		playLocalVideoIntoMountedElement();
	}, [playLocalVideoIntoMountedElement]);

	React.useEffect(() => {
		void syncAvailableCameras().catch(() => undefined);
	}, [syncAvailableCameras]);

	React.useEffect(() => {
		if (mediaDeviceController.permissionState === "granted") {
			setPrestartMicrophoneReady(true);
			return;
		}
		if (mediaDeviceController.permissionState === "denied") {
			setPrestartMicrophoneReady(false);
			setMicrophoneMuted(true);
		}
	}, [mediaDeviceController.permissionState]);

	React.useEffect(() => {
		setMediaError(mediaDeviceController.error?.message ?? null);
	}, [mediaDeviceController.error]);

	React.useEffect(() => {
		const intervalId = window.setInterval(() => setClockTick(Date.now()), 1000);
		return () => window.clearInterval(intervalId);
	}, []);

	React.useEffect(
		() => () => {
			void leaveLocalRoom().catch((error) =>
				console.error("Room cleanup failed", error),
			);
		},
		[leaveLocalRoom],
	);

	React.useEffect(() => {
		if (!roomJoined || metadata.status !== "start" || !metadata.sessionId) {
			setViewerUrl(null);
			setViewerLinkLoading(false);
			setViewerLinkError(t("room.qrUnavailable"));
			return;
		}

		let cancelled = false;
		let refreshTimer: ReturnType<typeof setTimeout>;

		const loadViewerUrl = async () => {
			try {
				setViewerLinkLoading(true);
				setViewerLinkError(null);
				const response = await requestMobileViewerLink({
					channelName,
				});
				if (!cancelled) {
					setViewerUrl(response.viewerUrl);
					setViewerExpiresAt(0);
					setViewerRoomKey(`${channelName}:${metadata.sessionId}`);
				}
			} catch (caughtError) {
				if (!cancelled) {
					setViewerUrl(null);
					setViewerExpiresAt(0);
					refreshTimer = setTimeout(loadViewerUrl, 15000);
					setViewerLinkError(
						caughtError instanceof Error
							? caughtError.message
							: t("room.qrGenerateFailed"),
					);
				}
			} finally {
				if (!cancelled) {
					setViewerLinkLoading(false);
				}
			}
		};

		void loadViewerUrl();

		return () => {
			cancelled = true;
			clearTimeout(refreshTimer);
		};
	}, [channelName, roomJoined, metadata.status, metadata.sessionId, t]);

	React.useEffect(() => {
		const bridge = pluginBridgeRef.current;
		if (!bridge) {
			return;
		}

		if (roomJoined && metadata.status === "stopping") return;
		if (!roomJoined || metadata.status !== "start") {
			if (roomJoined && metadata.status === "end")
				bridge.clearCaptions("session-ended");
			bridge.stop();
			pluginCaptionCacheRef.current.clear();
			return;
		}

		bridge.configure({
			channelName,
		});
	}, [channelName, metadata.status, roomJoined]);

	React.useEffect(() => {
		if (!roomJoined || metadata.status !== "start") {
			return;
		}
		pluginBridgeRef.current?.sendSessionSnapshot({
			viewerLink:
				viewerUrl && viewerRoomKey === `${channelName}:${metadata.sessionId}`
					? { url: viewerUrl, expiresAt: viewerExpiresAt }
					: undefined,
			sourceLanguages,
			targetLanguages,
			activeTargetLanguage,
			contentMode: displayMode === "target" ? "target" : "both",
			displayRows: 1,
		});
	}, [
		activeTargetLanguage,
		displayMode,
		metadata.status,
		roomJoined,
		sourceLanguages,
		targetLanguages,
		viewerUrl,
		viewerRoomKey,
		channelName,
		metadata.sessionId,
		viewerExpiresAt,
	]);

	React.useEffect(() => {
		if (!roomJoined || metadata.status !== "start") {
			return;
		}

		const projectedLines = projectPluginSubtitleLines(
			subtitles,
			"append",
			targetLanguages,
		);
		const payloads = projectedLines.map((line) =>
			toPluginCaptionPayload({
				channelName,
				line,
				members,
			}),
		);
		const updates = buildPluginCaptionUpdates(
			payloads,
			pluginCaptionCacheRef.current,
			getPluginCaptionInvalidations(subtitles, projectedLines),
		);
		pluginCaptionCacheRef.current = updates.nextCache;

		for (const lineId of updates.removedLineIds) {
			pluginBridgeRef.current?.removeCaption(lineId);
		}
		for (const payload of updates.upserts) {
			pluginBridgeRef.current?.sendCaption(payload);
		}
	}, [
		channelName,
		members,
		metadata.status,
		roomJoined,
		subtitles,
		targetLanguages,
	]);

	React.useEffect(() => {
		if (!roomJoined || metadata.status !== "end") return;
		if (metadata.closeReason === "expired")
			setError(t("errors.roomExpiredClosed"));
		void leaveLocalRoom(true).catch((error) => setError(error.message));
	}, [roomJoined, metadata.status, metadata.closeReason, leaveLocalRoom, t]);

	const displayName = identity?.displayName ?? "";
	const effectiveDisplayName = nickname.trim() || displayName;

	React.useEffect(() => {
		if (!identity || !nicknameCacheHydrated) {
			return;
		}
		const identityKey = buildIdentityKey(identity);
		const nextDefaultNickname = getDefaultNickname(
			identity.displayName,
			demoNickname,
		);
		const nextState = resolvePrestartNicknameState({
			cache: prestartNicknameCacheRef.current,
			defaultNickname: nextDefaultNickname,
			identityKey,
		});
		prestartNicknameCacheRef.current = nextState;
		setNickname(nextState.value);
		setNicknameIdentityKey(nextState.identityKey);
		setNicknameUserEdited(nextState.userEdited);
	}, [demoNickname, identity, nicknameCacheHydrated]);

	const handleNicknameChange = React.useCallback((value: string) => {
		setNickname(value);
		setNicknameUserEdited(true);
	}, []);

	const isController = metadata.controllerUserId === uidRef.current;
	const shouldStopBeforeLeaving =
		roomJoined &&
		metadata.status !== "end" &&
		isController &&
		Boolean(metadata.agentId);
	const canToggleMedia = !busy && !mediaBusy;
	const sttRunning = metadata.status === "start";
	const countdownText = formatCountdown(metadata.startedAt);
	const controllerDisplayName =
		members.find((member) => member.userId === metadata.controllerUserId)
			?.displayName ??
		metadata.controllerUserId ??
		"";
	const sessionLimitLabel = countdownText;
	const activeSpeakerId =
		subtitles.at(-1)?.isFinal === false
			? subtitles.at(-1)?.speakerUid
			: undefined;
	const selectedProject = vendorQx ? "vendor-qx" : undefined;

	const readRoomForJoin = async (
		rtmSession: Pick<GroupRtmSession, "getMetadata" | "setMetadata">,
	) => {
		const current = await rtmSession.getMetadata();
		if (current.agentId && current.status !== "end") {
			const result = current.rtcEnvironment
				? await requestSttSessionStatus(current.agentId, current.rtcEnvironment)
				: await requestSttSessionStatus(current.agentId);
			if (result.status === "STOPPED" || result.status === "FAILED") {
				const ended: SttRoomMetadata = {
					status: "end",
					sessionId: current.sessionId,
				};
				await rtmSession.setMetadata(ended);
				return ended;
			}
		}
		return current;
	};

	const startSttAsController = async (
		rtmSession: GroupRtmSession,
		normalizedChannelName: string,
		languageSelection: ValidRoomLanguageSelection,
	) => {
		await rtmSession.withSttLock(async () => {
			const currentMetadata = await readRoomForJoin(rtmSession);
			if (currentMetadata.status === "start") {
				return;
			}
			if (
				currentMetadata.status === "starting" &&
				currentMetadata.controllerUserId &&
				currentMetadata.controllerUserId !== uidRef.current
			) {
				throw new Error(t("errors.channelStarting"));
			}

			await rtmSession.setMetadata({
				status: "starting",
				...(selectedProject ? { rtcEnvironment: selectedProject } : {}),
				controllerUserId: uidRef.current,
				recognitionMode: languageSelection.recognitionMode,
				sourceLanguages: languageSelection.sourceLanguages,
				targetLanguages: languageSelection.targetLanguages,
			});
			let createdAgentId: string | undefined;
			try {
				const response = await requestStartSttSession({
					channelName: normalizedChannelName,
					controllerUserId: uidRef.current,
					controllerName: effectiveDisplayName,
					recognitionMode: languageSelection.recognitionMode,
					sourceLanguages: languageSelection.sourceLanguages,
					targetLanguages: languageSelection.targetLanguages,

					viewerConfiguration: {
						subtitleRenderMode: "append",
						subtitleMessageFormat: "pb",
						brandName: brandSettings.productName,
						brandLogoUrl: brandSettings.logoAsset?.dataUrl ?? null,
					},
					rtcEnvironment: selectedProject,
					...buildKeywordsForStart(keywordsOverride),
				});
				createdAgentId = response.agentId;

				const startedMetadata = {
					...buildStartedRoomMetadata(response),
					...(selectedProject ? { rtcEnvironment: selectedProject } : {}),
				};
				// Retry only the same metadata publication, never create another task.
				await rtmSession
					.setMetadata(startedMetadata)
					.catch(() => rtmSession.setMetadata(startedMetadata));
			} catch (caughtError) {
				if (createdAgentId)
					await requestStopSttSession({
						agentId: createdAgentId,
						rtcEnvironment: selectedProject,
						controllerUserId: uidRef.current,
						roomControllerUserId: uidRef.current,
					}).catch((error) =>
						console.error(
							"Failed to stop unpublished STT task",
							createdAgentId,
							error,
						),
					);
				const message =
					caughtError instanceof Error
						? caughtError.message
						: t("room.startSttFailed");
				await rtmSession.setMetadata({
					...currentMetadata,
					status: "error",
					controllerUserId: uidRef.current,
					recognitionMode: languageSelection.recognitionMode,
					sourceLanguages: languageSelection.sourceLanguages,
					targetLanguages: languageSelection.targetLanguages,
					error: message,
				});
				throw caughtError;
			}
		});
	};

	const handleJoinRoom = async () => {
		if (!identity) {
			setError(t("errors.loginRequired"));
			return;
		}

		const normalizedChannelName = channelName.trim();
		const formCheck = buildPrestartFormCheck({
			mode: prestartMode,
			channelName: normalizedChannelName,
			recognitionMode,
			sourceLanguages,
			targetLanguages,
			messages: {
				invalidChannelName: t("errors.invalidChannelName"),
				selectSourceLanguage: t("errors.selectSourceLanguage"),
				selectTargetLanguage: t("errors.selectTargetLanguage"),
			},
		});
		if (!formCheck.ok) {
			setError(formCheck.message);
			return;
		}

		// RTM 2.3.0 remembers constructed UIDs even after logout, including failed joins.
		uidRef.current = createHumanUid();
		setBusy(true);
		setError(null);
		setMediaError(null);
		try {
			// Preserve the click's transient activation for the browser share picker.
			if (mediaAudioEnabled) {
				try {
					mediaAudioStreamRef.current = await captureMediaAudio();
				} catch (captureError) {
					if (
						!(captureError instanceof MediaAudioError) ||
						captureError.code !== "no-audio"
					)
						throw captureError;
					// Missing shared audio must not prevent the room from starting.
					// The in-room capture action can attach it to this RTC session later.
					setMediaError(t("mediaAudio.pending"));
				}
			}
			const [{ joinGroupRtcSession }, { joinGroupRtmSession }] =
				await Promise.all([
					import("#/lib/stt-group/client/rtc-client"),
					import("#/lib/stt-group/client/rtm-client"),
				]);
			const rtmToken = await requestRtmToken({ userId: uidRef.current });
			const initialMicrophoneEnabled = !microphoneMuted;
			const shouldEnableCameraAfterJoin = cameraEnabled;
			let joinedRtm: GroupRtmSession | undefined;
			const rtmSession = await joinGroupRtmSession({
				appId: rtmToken.appId,
				userId: uidRef.current,
				rtcUid: uidRef.current,
				token: rtmToken.token,
				channelName: normalizedChannelName,
				displayName: effectiveDisplayName,
				prepareRoom: readRoomForJoin,
				getRtcUserIds: () => {
					const rtc = rtcSessionRef.current;
					if (
						!joinedRtm ||
						rtmSessionRef.current !== joinedRtm ||
						rtc?.client.connectionState !== "CONNECTED"
					)
						return undefined;
					return rtc.client.remoteUsers.map((user) => String(user.uid));
				},
				onAdmissionRejected: (error) => {
					if (!joinedRtm || rtmSessionRef.current !== joinedRtm) return;
					setError(error.message);
					void leaveLocalRoom().catch((error) => setError(error.message));
				},
				onLockReleaseFailed: (error) => {
					if (!joinedRtm || rtmSessionRef.current !== joinedRtm) return;
					error.message = t("errors.roomLockRecoveryRequired");
					setError(error.message);
				},
				onMembers: (value) => {
					if (!joinedRtm || rtmSessionRef.current === joinedRtm)
						setMembers(value);
				},
				onMetadata: (value) => {
					if (!joinedRtm || rtmSessionRef.current === joinedRtm)
						setMetadata(value);
				},
			});
			joinedRtm = rtmSession;
			rtmSessionRef.current = rtmSession;
			const latestMetadata = await rtmSession.getMetadata();
			const roomAction = resolvePrestartRoomAction({
				mode: prestartMode,
				metadata: latestMetadata,
				formCheck,
				roomNotStartedMessage: t("errors.roomNotStarted"),
			});
			if (roomAction.kind === "reject") {
				throw new Error(roomAction.message);
			}
			const rtcEnvironment =
				roomAction.kind === "start"
					? selectedProject
					: latestMetadata.rtcEnvironment;

			const rtcToken = await requestRtcToken({
				channelName: normalizedChannelName,
				uid: uidRef.current,
				rtcEnvironment,
			});
			if (rtmSessionRef.current !== rtmSession) return;
			let joinedRtc: GroupRtcSession | undefined;
			const rtcSession = await joinGroupRtcSession({
				appId: rtcToken.appId,
				channelName: normalizedChannelName,
				uid: Number(rtcToken.uid),
				token: rtcToken.token,
				pubBotUid: latestMetadata.pubBotUid,
				initialMicrophoneEnabled,
				mediaAudioStream: mediaAudioStreamRef.current,
				onMediaAudioEnded: () => {
					mediaAudioStreamRef.current = null;
					setMediaAudioActive(false);
					setMediaError(t("mediaAudio.ended"));
				},
				cameraDeviceId: selectedCameraDeviceIdRef.current || undefined,
				microphoneDeviceId: mediaDeviceController.activeDeviceId,
				subtitleMessageFormat: "pb",
				onSubtitle: (message) => {
					if (
						rtmSessionRef.current !== rtmSession ||
						(joinedRtc && rtcSessionRef.current !== joinedRtc)
					)
						return;
					setSubtitles((current) =>
						reduceSubtitleMessage(current, message, Date.now(), "append"),
					);
				},
				onRemoteUsersChange: (value) => {
					if (
						rtmSessionRef.current === rtmSession &&
						(!joinedRtc || rtcSessionRef.current === joinedRtc)
					)
						setRemoteRtcUsers(value);
				},
				onRtcPresenceChange: () => {
					if (
						rtmSessionRef.current !== rtmSession ||
						!joinedRtc ||
						rtcSessionRef.current !== joinedRtc
					)
						return;
					void rtmSession
						.reconcileAdmission()
						.catch((error) =>
							console.warn("Room admission reconciliation failed", error),
						);
				},
			});
			if (rtmSessionRef.current !== rtmSession) {
				await rtcSession.leave();
				return;
			}
			joinedRtc = rtcSession;
			rtcSessionRef.current = rtcSession;
			setMediaAudioActive(Boolean(mediaAudioStreamRef.current));
			mediaDeviceController.attachRtcSession(rtcSession);
			if (roomAction.kind === "start") {
				await startSttAsController(
					rtmSession,
					normalizedChannelName,
					roomAction.languageSelection,
				);
			}
			if (rtmSessionRef.current !== rtmSession) return;
			const activeMetadata = await rtmSession.getMetadata();
			if (rtmSessionRef.current !== rtmSession) return;
			if (activeMetadata.status === "end") {
				await leaveLocalRoom(true);
				return;
			}
			if ((activeMetadata.rtcEnvironment ?? "") !== (rtcEnvironment ?? "")) {
				throw new Error(t("errors.channelStarting"));
			}
			await rtmSession.ensureAdmission();
			if (rtmSessionRef.current !== rtmSession) return;
			rtcSession.setPubBotUid(activeMetadata.pubBotUid);
			setMicrophoneMuted(!initialMicrophoneEnabled);
			if (shouldEnableCameraAfterJoin) {
				localCameraPreviewRef.current?.close();
				localCameraPreviewRef.current = null;
				await rtcSession.setCameraEnabled(true, localVideoElementRef.current);
			}

			if (rtmSessionRef.current !== rtmSession) return;
			setMetadata(activeMetadata);
			setChannelName(normalizedChannelName);
			setRoomJoined(true);
			setSubtitles([]);
		} catch (caughtError) {
			setError(mediaAudioMessage(caughtError));
			await leaveLocalRoom().catch((error) =>
				console.error("Room cleanup failed", error),
			);
		} finally {
			setBusy(false);
		}
	};

	const handleLeaveRoom = async () => {
		setBusy(true);
		setError(null);
		let ended = false;
		try {
			if (rtmSessionRef.current && shouldStopBeforeLeaving) {
				ended = await stopSttAsController(
					rtmSessionRef.current,
					metadata,
					"manual",
				);
			}
			await leaveLocalRoom(ended).catch((error) =>
				console.error("Room cleanup failed", error),
			);
		} catch (error) {
			setError(
				error instanceof Error
					? mediaAudioMessage(error)
					: t("room.leaveRoomFailed"),
			);
		} finally {
			setBusy(false);
		}
	};

	const handleToggleMediaAudio = async () => {
		const session = rtcSessionRef.current;
		if (!session || mediaBusy || busy) return;
		setMediaBusy(true);
		setMediaError(null);
		let stream: MediaStream | null = null;
		try {
			if (!mediaAudioActive) stream = await captureMediaAudio();
			if (rtcSessionRef.current !== session) {
				stopMediaAudio(stream);
				return;
			}
			await session.setMediaAudioStream(stream);
			mediaAudioStreamRef.current = stream;
			setMediaAudioActive(
				Boolean(
					stream?.getAudioTracks().some((track) => track.readyState === "live"),
				),
			);
		} catch (error) {
			stopMediaAudio(stream);
			setMediaError(mediaAudioMessage(error));
		} finally {
			setMediaBusy(false);
		}
	};

	const handleToggleMicrophone = async () => {
		if (!rtcSessionRef.current) {
			setMicrophoneMuted((current) => !current);
			setMediaError(null);
			return;
		}

		const nextMuted = !microphoneMuted;
		setMediaBusy(true);
		setMediaError(null);
		try {
			await rtcSessionRef.current.setMicrophoneMuted(nextMuted);
			setMicrophoneMuted(nextMuted);
		} catch (caughtError) {
			setMediaError(
				caughtError instanceof Error
					? caughtError.message
					: t("room.toggleMicFailed"),
			);
		} finally {
			setMediaBusy(false);
		}
	};

	const handleSelectCameraDevice = async (deviceId: string) => {
		setMediaBusy(true);
		setMediaError(null);
		try {
			await rtcSessionRef.current?.setCameraDevice?.(deviceId);
			await localCameraPreviewRef.current?.setDevice(deviceId);
			selectedCameraDeviceIdRef.current = deviceId;
			setSelectedCameraDeviceId(deviceId);
		} catch (error) {
			setMediaError(
				error instanceof Error ? error.message : t("room.toggleCameraFailed"),
			);
		} finally {
			setMediaBusy(false);
		}
	};
	const handleToggleCamera = async () => {
		if (!rtcSessionRef.current) {
			const nextEnabled = !cameraEnabled;
			setMediaBusy(true);
			setMediaError(null);
			try {
				if (nextEnabled) {
					const { createLocalCameraPreviewSession } = await import(
						"#/lib/stt-group/client/rtc-client"
					);
					const previewSession = await createLocalCameraPreviewSession(
						selectedCameraDeviceIdRef.current || undefined,
					);
					localCameraPreviewRef.current?.close();
					localCameraPreviewRef.current = previewSession;
					previewSession.play(localVideoElementRef.current);
				} else {
					localCameraPreviewRef.current?.close();
					localCameraPreviewRef.current = null;
				}
				setCameraEnabled(nextEnabled);
				await syncAvailableCameras();
			} catch (caughtError) {
				setMediaError(
					caughtError instanceof Error
						? caughtError.message
						: t("room.toggleCameraFailed"),
				);
			} finally {
				setMediaBusy(false);
			}
			return;
		}

		const nextEnabled = !cameraEnabled;
		setMediaBusy(true);
		setMediaError(null);
		try {
			await rtcSessionRef.current.setCameraEnabled(
				nextEnabled,
				localVideoElementRef.current,
			);
			setCameraEnabled(nextEnabled);
			await syncAvailableCameras();
		} catch (caughtError) {
			setMediaError(
				caughtError instanceof Error
					? caughtError.message
					: t("room.toggleCameraFailed"),
			);
		} finally {
			setMediaBusy(false);
		}
	};

	const stopSttAsController = React.useCallback(
		(
			rtmSession: GroupRtmSession,
			expected: SttRoomMetadata,
			closeReason: SttRoomCloseReason,
		) => {
			if (stopRequestRef.current) return stopRequestRef.current;
			const request = (async () => {
				const controllerUserId = uidRef.current;
				assertControllerCanStop({
					controllerUserId,
					roomControllerUserId: expected.controllerUserId ?? "",
				});

				await requestStopSttSession({
					agentId: expected.agentId ?? "",

					...(expected.rtcEnvironment
						? { rtcEnvironment: expected.rtcEnvironment }
						: {}),
					controllerUserId,
					roomControllerUserId: expected.controllerUserId ?? "",
				});
				// Stop success is final; RTM notification failure must not undo it.
				pluginBridgeRef.current?.clearCaptions("session-ended");
				pluginBridgeRef.current?.stop();
				pluginCaptionCacheRef.current.clear();
				try {
					await rtmSession.setMetadata({
						status: "end",
						sessionId: expected.sessionId,
						closeReason,
					});
				} catch (error) {
					setError(
						error instanceof Error ? error.message : t("room.leaveRoomFailed"),
					);
				}
				return true;
			})();
			const pending = request.finally(() => {
				stopRequestRef.current = null;
			});
			stopRequestRef.current = pending;
			return pending;
		},
		[t],
	);

	const expireRoom = React.useCallback(
		async (
			session: GroupRtmSession,
			current: SttRoomMetadata,
			reason: "expired",
		) => {
			try {
				await stopSttAsController(session, current, reason);
				await leaveLocalRoom(true).catch((error) =>
					console.error("Room cleanup failed", error),
				);
			} catch (error) {
				setError(
					error instanceof Error ? error.message : t("room.stopSttFailed"),
				);
			}
		},
		[stopSttAsController, leaveLocalRoom, t],
	);

	useRoomExperienceLimit({
		active: roomJoined && isController,

		metadata,
		session: rtmSessionRef.current,
		onExpire: expireRoom,
	});

	const handleLogout = () => {
		redirectToAuthLogout();
	};

	const handleStopRequest = () => {
		if (shouldStopBeforeLeaving) {
			setActiveOverlay("confirm-stop");
			return;
		}
		void handleLeaveRoom();
	};

	const handleLogoSelected = (file: File) => {
		if (!isSupportedLogoFile(file)) {
			setError(t("branding.logoFileTypeUnsupported"));
			return;
		}
		setPendingLogoFile(file);
	};

	const handleLogoConfirmed = (dataUrl: string, file: File) => {
		setDraftBrandSettings(
			createBrandSettings(
				{
					...draftBrandSettings,
					logoAsset: {
						dataUrl,
						mimeType: file.type,
						name: file.name,
					},
				},
				locale,
			),
		);
		setPendingLogoFile(null);
	};

	const handleOpenSkinSettings = () => {
		setDraftBrandSettings(createBrandSettings(brandSettings, locale));
		setPendingLogoFile(null);
		setActiveOverlay("skin-settings");
	};

	const handleCloseOverlay = () => {
		if (activeOverlay === "skin-settings") {
			setDraftBrandSettings(createBrandSettings(brandSettings, locale));
			setPendingLogoFile(null);
		}
		setActiveOverlay(null);
	};

	React.useEffect(() => {
		document.body.dataset.activeOverlay = activeOverlay ?? "";
		return () => {
			delete document.body.dataset.activeOverlay;
		};
	}, [activeOverlay]);

	const handleConfirmBrandSettings = () => {
		setBrandSettings(createBrandSettings(draftBrandSettings, locale));
		setPendingLogoFile(null);
		setActiveOverlay(null);
		setBrandingToast(t("branding.skinSettingsSaved"));
	};

	const handleConfirmKeywords = (keywords: string[]) => {
		setError(null);
		if (!writeKeywordsOverride(keywords)) {
			setError(t("errors.keywordsSaveFailed"));
			return;
		}
		setKeywordsOverride(keywords);
		setKeywordsToast(t("overlays.keywordsSaved"));
	};

	const handleConfirmedStop = () => {
		setActiveOverlay(null);
		void handleLeaveRoom();
	};

	const handleRecognitionModeChange = (mode: PrestartRecognitionMode) => {
		setPrestartRecognitionMode(mode);
		if (mode === "auto") {
			setRecognitionMode("auto");
			setSourceLanguages([]);
			return;
		}
		const nextSourceLanguages = resolveSourceLanguagesForRecognitionModeChange({
			currentMode: prestartRecognitionMode,
			nextMode: mode,
			sourceLanguages,
		});
		const nextRecognitionMode: RecognitionMode =
			mode === "multi" ? "multi" : "single";
		const nextSources =
			nextRecognitionMode === "single"
				? nextSourceLanguages.slice(0, 1)
				: nextSourceLanguages;
		const nextTargets =
			nextRecognitionMode === "single" && nextSources[0]
				? targetLanguages.filter((language) => language !== nextSources[0])
				: targetLanguages;
		setRecognitionMode(nextRecognitionMode);
		setSourceLanguages(nextSources);
		setTargetLanguages(nextTargets);
	};

	const handleSourceLanguagesChange = (languages: LanguageCode[]) => {
		const nextSources =
			recognitionMode === "single" ? languages.slice(0, 1) : languages;
		const nextTargets =
			recognitionMode === "single" && nextSources[0]
				? targetLanguages.filter((language) => language !== nextSources[0])
				: targetLanguages;
		setSourceLanguages(nextSources);
		setTargetLanguages(nextTargets);
	};

	const handleTargetLanguagesChange = (languages: LanguageCode[]) => {
		setTargetLanguages(languages);
	};

	const productStage = (
		<SubtitleStage
			roomJoined={roomJoined}
			sttRunning={sttRunning}
			sourceLanguages={sourceLanguages}
			targetLanguages={targetLanguages}
			activeTargetLanguage={activeTargetLanguage}
			subtitleRenderMode={"append"}
			displayMode={displayMode}
			lines={subtitles}
			members={members}
			onDisplayModeChange={setDisplayMode}
			onActiveTargetLanguageChange={setActiveTargetLanguage}
		/>
	);

	const renderPrestartSide = ({
		forceBusy = false,
		forceCanStart = true,
	}: {
		forceBusy?: boolean;
		forceCanStart?: boolean;
	} = {}) => (
		<PrestartPanel
			microphoneControl={mediaDeviceController}
			mode={prestartMode}
			channelName={channelName}
			nickname={nickname}
			recognitionMode={prestartRecognitionMode}
			sourceLanguages={sourceLanguages}
			targetLanguages={targetLanguages}
			cameraDevices={cameraDevices}
			selectedCameraDeviceId={selectedCameraDeviceId}
			subtitleDisplayMode={displayMode}
			busy={forceBusy || busy}
			canStart={!roomJoined && !forceBusy && !busy && forceCanStart}
			microphoneMuted={microphoneMuted}
			cameraEnabled={cameraEnabled}
			microphoneReady={prestartMicrophoneReady}
			mediaAudioEnabled={mediaAudioEnabled}
			onMediaAudioEnabledChange={setMediaAudioEnabled}
			mediaBusy={mediaBusy}
			mediaError={mediaError}
			onChannelNameChange={setChannelName}
			onNicknameChange={handleNicknameChange}
			onRecognitionModeChange={handleRecognitionModeChange}
			onSourceLanguagesChange={handleSourceLanguagesChange}
			onTargetLanguagesChange={handleTargetLanguagesChange}
			onSubtitleDisplayModeChange={setDisplayMode}
			onSelectCameraDevice={handleSelectCameraDevice}
			onToggleMicrophone={handleToggleMicrophone}
			onToggleCamera={handleToggleCamera}
			onStart={handleJoinRoom}
			onModeChange={setPrestartMode}
			onRandomChannelName={() => setChannelName(createDefaultChannelName())}
			onOpenAdvanced={() => setActiveOverlay("advanced")}
			localVideoRef={localVideoRef}
		/>
	);

	const productSide = roomJoined ? (
		<ParticipantsPanel
			members={members}
			remoteRtcUsers={remoteRtcUsers}
			localUserId={uidRef.current}
			activeSpeakerId={activeSpeakerId}
			controllerUserId={metadata.controllerUserId}
			controllerDisplayName={controllerDisplayName}
			sessionLimitLabel={sessionLimitLabel}
			channelName={channelName}
			recognitionMode={recognitionMode}
			sourceLanguages={sourceLanguages}
			targetLanguages={targetLanguages}
			subtitleDisplayMode={displayMode}
			microphoneMuted={microphoneMuted}
			cameraEnabled={cameraEnabled}
			localVideoRef={localVideoRef}
		/>
	) : (
		renderPrestartSide()
	);

	if (authLoading) {
		return <main className="stt-loading-screen" aria-hidden="true" />;
	}

	if (!identity) {
		return <main className="stt-loading-screen" aria-hidden="true" />;
	}

	return (
		<ProductShell
			brandName={brandSettings.productName}
			brandLogoUrl={brandSettings.logoAsset?.dataUrl ?? null}
			displayName={effectiveDisplayName}
			avatarLabel={getAvatarLabel(effectiveDisplayName)}
			avatarTitle={getAvatarTitle(effectiveDisplayName)}
			avatarDisplayText={getAvatarDisplayText(effectiveDisplayName)}
			channelName={channelName}
			uid={uidRef.current}
			agentId={metadata.agentId}
			roomJoined={roomJoined}
			sttRunning={sttRunning}
			countdownText={countdownText}
			sidePanelVisible={sidePanelVisible}
			onBack={() => {
				window.location.href = "/";
			}}
			onSidePanelToggle={() => setSidePanelVisible((current) => !current)}
			onLogout={handleLogout}
			onOpenPlugin={() => setActiveOverlay("plugin")}
			onOpenQr={() => setActiveOverlay("qr")}
			onOpenPreset={
				presetsAvailable ? () => setActiveOverlay("preset") : undefined
			}
			onOpenSkinSettings={handleOpenSkinSettings}
			stage={productStage}
			side={productSide}
			dock={
				<ControlDock
					microphoneControl={mediaDeviceController}
					visible={roomJoined}
					mediaAudioActive={mediaAudioActive}
					onToggleMediaAudio={handleToggleMediaAudio}
					microphoneMuted={microphoneMuted}
					cameraEnabled={cameraEnabled}
					busy={busy || mediaBusy || (roomJoined && !canToggleMedia)}
					canStop={roomJoined}
					errorMessage={mediaError}
					cameraDevices={cameraDevices}
					selectedCameraDeviceId={selectedCameraDeviceId}
					onSelectCameraDevice={handleSelectCameraDevice}
					onToggleMicrophone={handleToggleMicrophone}
					onToggleCamera={handleToggleCamera}
					onStop={handleStopRequest}
				/>
			}
			overlays={
				<>
					<AccessOverlays
						channelName={channelName}
						activeOverlay={activeOverlay}
						vendorQx={vendorQx}
						onVendorQxChange={changeVendorQx}
						brandSettings={draftBrandSettings}
						pendingLogoFile={pendingLogoFile}
						viewerUrl={viewerUrl}
						viewerLinkLoading={viewerLinkLoading}
						viewerLinkError={viewerLinkError}
						pluginConnectionStatus={getPluginBridgeStatusLabel(
							pluginBridgeStatus,
							t,
						)}
						keywordsOverride={keywordsOverride}
						onConfirmKeywords={handleConfirmKeywords}
						onBrandSettingsChange={(next) =>
							setDraftBrandSettings(createBrandSettings(next, locale))
						}
						onConfirmBrandSettings={handleConfirmBrandSettings}
						onLogoSelected={handleLogoSelected}
						onLogoReedit={setPendingLogoFile}
						onLogoCanceled={() => setPendingLogoFile(null)}
						onLogoConfirmed={handleLogoConfirmed}
						onClose={handleCloseOverlay}
						onConfirmStop={handleConfirmedStop}
					/>
					{brandingToast ? (
						<div className="toast success">{brandingToast}</div>
					) : null}
					{keywordsToast ? (
						<div className="toast success">{keywordsToast}</div>
					) : null}

					{mediaDeviceController.showDeviceSwitchNotice ? (
						<output className="toast info" aria-live="polite">
							{t(
								mediaDeviceController.deviceSwitchNotice === "fallback"
									? "room.audioDeviceFallback"
									: "room.audioDeviceSwitched",
							)}
						</output>
					) : null}
					{error ? <div className="toast error">{error}</div> : null}
					{metadata.error && metadata.error !== error ? (
						<div className="toast warning">{metadata.error}</div>
					) : null}
					{metadata.startedAt ? (
						<div className="sr-only">
							{t("errors.sessionStartedAt", {
								time: formatTime(metadata.startedAt, locale),
							})}
						</div>
					) : null}
				</>
			}
		/>
	);
}
