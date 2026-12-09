import AgoraRTC, {
	type IAgoraRTCClient,
	type ICameraVideoTrack,
	type ILocalAudioTrack,
	type IMicrophoneAudioTrack,
	type IRemoteAudioTrack,
	type IRemoteVideoTrack,
	type UID,
} from "agora-rtc-sdk-ng";
import type { DecodedSttTextMessage } from "../domain";
import {
	createMediaAudioMixer,
	type MediaAudioMixer,
	stopMediaAudio,
} from "./media-audio";
import { decodeSttTextMessage } from "./stt-message-decoder";

export type RtcJoinMode = "participant" | "viewer";

type GroupRtcSessionOptions = {
	appId: string;
	channelName: string;
	uid: UID;
	token: string | null;
	pubBotUid?: string;
	mode?: RtcJoinMode;
	initialMicrophoneEnabled?: boolean;
	mediaAudioStream?: MediaStream | null;
	onMediaAudioEnded?: () => void;
	microphoneDeviceId?: string;
	cameraDeviceId?: string;
	subtitleMessageFormat?: "pb" | "json";
	onSubtitle: (message: DecodedSttTextMessage) => void;
	onRemoteUsersChange?: (users: RemoteRtcUser[]) => void;
	onRtcPresenceChange?: () => void;
};

export type RemoteRtcUser = {
	uid: string;
	audioTrack?: IRemoteAudioTrack;
	videoTrack?: IRemoteVideoTrack;
};

export type GroupRtcSession = {
	client: IAgoraRTCClient;
	localUid: UID;
	setPubBotUid: (uid?: string) => void;
	setMediaAudioStream: (stream: MediaStream | null) => Promise<void>;
	setMicrophoneDevice: (deviceId: string) => Promise<void>;
	setCameraDevice?: (deviceId: string) => Promise<void>;
	setMicrophoneMuted: (muted: boolean) => Promise<void>;
	rebuildMicrophoneTrack: () => Promise<void>;
	setCameraEnabled: (
		enabled: boolean,
		previewElement?: HTMLElement | null,
	) => Promise<void>;
	playLocalVideo: (previewElement: HTMLElement | null) => void;
	leave: () => Promise<void>;
};

export type LocalCameraPreviewSession = {
	setDevice: (deviceId: string) => Promise<void>;
	play: (previewElement: HTMLElement | null) => void;
	close: () => void;
};

export type MediaDeviceOption = {
	deviceId: string;
	label: string;
	groupId?: string;
};

export const listAvailableMediaDevices = async (): Promise<{
	microphones: MediaDeviceOption[];
	cameras: MediaDeviceOption[];
}> => {
	if (typeof navigator === "undefined" || !navigator.mediaDevices) {
		return {
			microphones: [],
			cameras: [],
		};
	}

	const devices = await navigator.mediaDevices.enumerateDevices();

	return {
		microphones: devices
			.filter((device) => device.kind === "audioinput")
			.map((device, index) => ({
				deviceId: device.deviceId,
				label: device.label || `Microphone ${index + 1}`,
			})),
		cameras: devices
			.filter((device) => device.kind === "videoinput")
			.map((device, index) => ({
				deviceId: device.deviceId,
				label: device.label || `Camera ${index + 1}`,
			})),
	};
};

export const createLocalCameraPreviewSession = async (
	cameraId?: string,
): Promise<LocalCameraPreviewSession> => {
	const cameraTrack = await AgoraRTC.createCameraVideoTrack(
		cameraId ? { cameraId } : undefined,
	);
	return {
		setDevice: (deviceId) => cameraTrack.setDevice(deviceId),
		play: (previewElement) => {
			if (previewElement) {
				cameraTrack.play(previewElement, { fit: "cover" });
			}
		},
		close: () => {
			cameraTrack.stop();
			cameraTrack.close();
		},
	};
};

export const joinGroupRtcSession = async ({
	appId,
	channelName,
	uid,
	token,
	pubBotUid,
	mode = "participant",
	initialMicrophoneEnabled = true,
	mediaAudioStream = null,
	onMediaAudioEnded,
	microphoneDeviceId,
	cameraDeviceId,
	onSubtitle,
	onRemoteUsersChange,
	onRtcPresenceChange,
}: GroupRtcSessionOptions): Promise<GroupRtcSession> => {
	AgoraRTC.setParameter("EXPERIMENTS", {
		enableStringuidCompatible: true,
	});

	const client = AgoraRTC.createClient({ mode: "rtc", codec: "vp8" });
	let activePubBotUid = pubBotUid;
	let activeMicrophoneDeviceId = microphoneDeviceId;
	let microphoneTrack: IMicrophoneAudioTrack | null = null;
	let microphoneEnabled = initialMicrophoneEnabled;
	let microphoneRebuildPromise: Promise<void> | null = null;
	let microphoneOperation: Promise<void> = Promise.resolve();
	const queueMicrophoneOperation = (operation: () => Promise<void>) => {
		const next = microphoneOperation
			.catch(() => undefined)
			.then(async () => {
				if (!leaving) await operation();
			});
		microphoneOperation = next;
		return next;
	};
	let leaving = false;
	let mixer: MediaAudioMixer | null = null;
	let mixedTrack: ILocalAudioTrack | null = null;
	let sharedStream: MediaStream | null = null;
	let removeSharedListeners = () => {};
	const syncMixedMicrophone = () =>
		mixer?.setMicrophone(
			microphoneEnabled
				? (microphoneTrack?.getMediaStreamTrack() ?? null)
				: null,
		);
	const replaceMediaAudioStream = async (stream: MediaStream | null) => {
		if (mode === "viewer" || leaving) {
			stopMediaAudio(stream);
			return;
		}
		const nextMixer = stream ? await createMediaAudioMixer(stream) : null;
		if (leaving) {
			await nextMixer?.close();
			stopMediaAudio(stream);
			return;
		}
		let nextTrack: ILocalAudioTrack | null = null;
		try {
			nextTrack = nextMixer
				? AgoraRTC.createCustomAudioTrack({ mediaStreamTrack: nextMixer.track })
				: null;
			const previous = mixedTrack ?? microphoneTrack;
			if (previous) await client.unpublish([previous]);
			try {
				if (nextTrack) await client.publish([nextTrack]);
				else if (microphoneTrack && microphoneEnabled)
					await client.publish([microphoneTrack]);
			} catch (error) {
				if (previous) await client.publish([previous]).catch(() => undefined);
				throw error;
			}
		} catch (error) {
			nextTrack?.close();
			await nextMixer?.close();
			throw error;
		}
		removeSharedListeners();
		mixedTrack?.close();
		await mixer?.close();
		stopMediaAudio(sharedStream);
		sharedStream = stream;
		mixer = nextMixer;
		mixedTrack = nextTrack;
		syncMixedMicrophone();
		let endedHandled = false;
		const ended = () => {
			if (sharedStream !== stream || leaving || endedHandled) return;
			endedHandled = true;
			void setMediaAudioStream(null).catch((error) =>
				console.error("Failed to restore microphone", error),
			);
			onMediaAudioEnded?.();
		};
		for (const track of stream?.getTracks() ?? [])
			track.addEventListener("ended", ended);
		removeSharedListeners = () => {
			for (const track of stream?.getTracks() ?? [])
				track.removeEventListener("ended", ended);
		};
		// Sharing can end while the SDK is publishing the mixed track.
		if (stream?.getTracks().some((track) => track.readyState === "ended"))
			ended();
	};
	let mediaChange: Promise<void> = Promise.resolve();
	const setMediaAudioStream = (stream: MediaStream | null) => {
		const change = mediaChange
			.catch(() => undefined)
			.then(() => replaceMediaAudioStream(stream));
		mediaChange = change;
		return change;
	};
	let activeCameraDeviceId = cameraDeviceId;
	let cameraTrack: ICameraVideoTrack | null = null;
	let isCameraPublished = false;
	const remoteUsers = new Map<string, RemoteRtcUser>();

	const emitRemoteUsers = () => {
		onRemoteUsersChange?.([...remoteUsers.values()]);
	};

	const upsertRemoteUser = (uid: UID, next: Partial<RemoteRtcUser>) => {
		const key = String(uid);
		remoteUsers.set(key, {
			...remoteUsers.get(key),
			uid: key,
			...next,
		});
		emitRemoteUsers();
	};

	client.on("user-published", async (user, mediaType) => {
		if (leaving || mode === "viewer") {
			return;
		}
		await client.subscribe(user, mediaType);
		if (leaving) {
			user.audioTrack?.stop();
			user.videoTrack?.stop();
			await client.unsubscribe(user, mediaType).catch(() => undefined);
			return;
		}
		if (mediaType === "audio") {
			user.audioTrack?.play();
			upsertRemoteUser(user.uid, { audioTrack: user.audioTrack });
			return;
		}
		if (mediaType === "video") {
			upsertRemoteUser(user.uid, { videoTrack: user.videoTrack });
		}
	});

	client.on("user-unpublished", async (user, mediaType) => {
		await client.unsubscribe(user, mediaType).catch(() => undefined);
		const key = String(user.uid);
		const currentUser = remoteUsers.get(key);
		if (!currentUser) {
			return;
		}

		if (mediaType === "audio") {
			remoteUsers.set(key, { ...currentUser, audioTrack: undefined });
			emitRemoteUsers();
			return;
		}

		currentUser.videoTrack?.stop();
		remoteUsers.set(key, { ...currentUser, videoTrack: undefined });
		emitRemoteUsers();
	});
	client.on("user-joined", () => {
		if (!leaving) onRtcPresenceChange?.();
	});
	client.on("connection-state-change", (current, previous) => {
		if (!leaving && current === "CONNECTED" && previous === "RECONNECTING")
			onRtcPresenceChange?.();
	});
	client.on("user-left", (user) => {
		if (leaving) return;
		const remoteUser = remoteUsers.get(String(user.uid));
		remoteUser?.audioTrack?.stop();
		remoteUser?.videoTrack?.stop();
		remoteUsers.delete(String(user.uid));
		emitRemoteUsers();
		onRtcPresenceChange?.();
	});
	client.on("stream-message", async (senderUid, stream) => {
		if (!activePubBotUid || String(senderUid) !== activePubBotUid) {
			return;
		}

		try {
			onSubtitle(decodeSttTextMessage(stream));
		} catch (error) {
			console.error("Failed to decode STT stream message", error);
		}
	});

	type MicrophoneInputLogReason =
		| "track-created"
		| "device-switched"
		| "track-ended"
		| "track-rebuilt";
	const logMicrophoneInput = (
		reason: MicrophoneInputLogReason,
		track: IMicrophoneAudioTrack,
		requestedDeviceId = activeMicrophoneDeviceId,
	) => {
		try {
			const mediaStreamTrack = track.getMediaStreamTrack();
			console.info("[media-input]", {
				reason,
				requestedDeviceId: requestedDeviceId ?? null,
				label: track.getTrackLabel(),
				deviceId: mediaStreamTrack.getSettings().deviceId ?? null,
				readyState: mediaStreamTrack.readyState,
				enabled: mediaStreamTrack.enabled,
				muted: mediaStreamTrack.muted,
				volumeLevel: track.getVolumeLevel(),
			});
		} catch (error) {
			console.warn("[media-input] diagnostics-unavailable", {
				reason,
				requestedDeviceId: requestedDeviceId ?? null,
				error,
			});
		}
	};

	const createMicrophoneTrack = async (deviceId = activeMicrophoneDeviceId) => {
		const track = await AgoraRTC.createMicrophoneAudioTrack(
			deviceId ? { microphoneId: deviceId } : undefined,
		);
		logMicrophoneInput("track-created", track, deviceId);
		track.on("track-ended", () => {
			logMicrophoneInput("track-ended", track);
			if (!leaving && track === microphoneTrack) {
				void rebuildMicrophoneTrack().catch((error) => {
					console.error("Failed to rebuild microphone track", error);
				});
			}
		});
		return track;
	};

	const ensureMicrophonePublished = async () => {
		if (mode === "viewer") {
			return;
		}
		if (!microphoneTrack) {
			microphoneTrack = await createMicrophoneTrack();
		}
		if (mixer) syncMixedMicrophone();
		else await client.publish([microphoneTrack]);
	};

	const replaceMicrophoneTrack = async (
		deviceId = activeMicrophoneDeviceId,
	) => {
		const staleTrack = microphoneTrack;
		microphoneTrack = null;
		if (staleTrack) {
			mixer?.setMicrophone(null);
			if (!mixer) await client.unpublish([staleTrack]).catch(() => undefined);
			staleTrack.close();
		}
		if (mode !== "participant" || !microphoneEnabled || leaving) return;
		const track = await createMicrophoneTrack(deviceId);
		if (leaving) {
			track.close();
			return;
		}
		try {
			if (!mixer) await client.publish([track]);
		} catch (error) {
			track.close();
			throw error;
		}
		microphoneTrack = track;
		activeMicrophoneDeviceId = deviceId;
		if (mixer) syncMixedMicrophone();
		logMicrophoneInput("track-rebuilt", track);
	};
	const rebuildMicrophoneTrack = () => {
		if (microphoneRebuildPromise) return microphoneRebuildPromise;
		microphoneRebuildPromise = queueMicrophoneOperation(() =>
			replaceMicrophoneTrack(),
		).finally(() => {
			microphoneRebuildPromise = null;
		});
		return microphoneRebuildPromise;
	};

	const localUid = await client.join(appId, channelName, token, uid);
	try {
		if (mode === "participant" && initialMicrophoneEnabled) {
			microphoneTrack = await createMicrophoneTrack();
			if (mixer) syncMixedMicrophone();
			else await client.publish([microphoneTrack]);
		}

		if (mediaAudioStream) await setMediaAudioStream(mediaAudioStream);
	} catch (error) {
		microphoneTrack?.close();
		stopMediaAudio(mediaAudioStream);
		await client.leave().catch(() => undefined);
		throw error;
	}
	return {
		client,
		localUid,
		setMediaAudioStream,
		setPubBotUid: (nextUid) => {
			activePubBotUid = nextUid;
		},
		setMicrophoneDevice: (deviceId) =>
			queueMicrophoneOperation(async () => {
				if (mode === "viewer") return;
				if (
					microphoneTrack &&
					microphoneTrack.getMediaStreamTrack().readyState !== "ended"
				) {
					await microphoneTrack.setDevice(deviceId);
				} else {
					await replaceMicrophoneTrack(deviceId);
				}
				activeMicrophoneDeviceId = deviceId;
				syncMixedMicrophone();
				if (microphoneTrack)
					logMicrophoneInput("device-switched", microphoneTrack);
			}),
		setMicrophoneMuted: (muted) =>
			queueMicrophoneOperation(async () => {
				microphoneEnabled = !muted;
				if (!muted && !microphoneTrack) await ensureMicrophonePublished();
				if (!microphoneTrack) return;
				await microphoneTrack.setEnabled(!muted);
				syncMixedMicrophone();
			}),
		rebuildMicrophoneTrack,
		setCameraDevice: async (deviceId) => {
			if (mode === "viewer") return;
			if (cameraTrack) await cameraTrack.setDevice(deviceId);
			activeCameraDeviceId = deviceId;
		},
		setCameraEnabled: async (enabled, previewElement) => {
			if (leaving || mode === "viewer") {
				return;
			}
			if (enabled) {
				if (!cameraTrack) {
					cameraTrack = await AgoraRTC.createCameraVideoTrack(
						activeCameraDeviceId
							? { cameraId: activeCameraDeviceId }
							: undefined,
					);
					if (leaving) {
						cameraTrack.close();
						cameraTrack = null;
						return;
					}
				}
				if (!isCameraPublished) {
					const track = cameraTrack;
					await client.publish([track]);
					if (leaving) {
						await client.unpublish([track]).catch(() => undefined);
						track.stop();
						track.close();
						return;
					}
					isCameraPublished = true;
				}
				if (previewElement) {
					cameraTrack.play(previewElement, { fit: "cover" });
				}
				return;
			}

			if (cameraTrack) {
				cameraTrack.stop();
				if (isCameraPublished) {
					await client.unpublish([cameraTrack]).catch(() => undefined);
					isCameraPublished = false;
				}
				cameraTrack.close();
				cameraTrack = null;
			}
		},
		playLocalVideo: (previewElement) => {
			if (mode === "viewer") {
				return;
			}
			if (cameraTrack && previewElement) {
				cameraTrack.play(previewElement, { fit: "cover" });
			}
		},
		leave: async () => {
			leaving = true;
			await microphoneOperation.catch(() => undefined);
			await mediaChange.catch(() => undefined);
			removeSharedListeners();
			if (mixedTrack)
				await client.unpublish([mixedTrack]).catch(() => undefined);
			mixedTrack?.close();
			mixedTrack = null;
			await mixer?.close();
			mixer = null;
			stopMediaAudio(sharedStream);
			sharedStream = null;
			for (const remoteUser of remoteUsers.values()) {
				remoteUser.audioTrack?.stop();
				remoteUser.videoTrack?.stop();
			}
			remoteUsers.clear();
			emitRemoteUsers();
			if (cameraTrack) {
				cameraTrack.stop();
				if (isCameraPublished) {
					await client.unpublish([cameraTrack]).catch(() => undefined);
					isCameraPublished = false;
				}
				cameraTrack.close();
				cameraTrack = null;
			}
			if (microphoneTrack) {
				await client.unpublish([microphoneTrack]).catch(() => undefined);
				microphoneTrack.close();
				microphoneTrack = null;
			}
			await client.leave();
		},
	};
};
