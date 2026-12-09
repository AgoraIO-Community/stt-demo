import * as React from "react";
import {
	type MicrophoneDeviceStatus,
	resolveMicrophoneTarget,
} from "./media-device-policy";
import type { GroupRtcSession, MediaDeviceOption } from "./rtc-client";

export type MicrophonePermissionState =
	| "unknown"
	| "prompt"
	| "granted"
	| "denied";

export type MediaDeviceController = {
	activeDeviceId?: string;
	microphoneDevices: MediaDeviceOption[];
	selectedMicrophoneId: string;
	selectMicrophoneDevice: (id: string) => Promise<boolean>;
	deviceSwitchNotice: "switched" | "fallback" | null;
	permissionState: MicrophonePermissionState;
	deviceStatus: MicrophoneDeviceStatus;
	showDeviceSwitchNotice: boolean;
	error: Error | null;
	requestMicrophonePermission: () => Promise<void>;
	attachRtcSession: (session: GroupRtcSession | null) => void;
	retry: () => Promise<void>;
};

const enumerateMicrophones = async (): Promise<MediaDeviceOption[]> => {
	if (typeof navigator === "undefined" || !navigator.mediaDevices) return [];
	const devices = await navigator.mediaDevices.enumerateDevices();
	return devices
		.filter((device) => device.kind === "audioinput")
		.map((device) => ({
			deviceId: device.deviceId,
			label: device.label,
			groupId: device.groupId,
		}));
};

export const useMediaDeviceController = (): MediaDeviceController => {
	const [microphoneDevices, setMicrophoneDevices] = React.useState<
		MediaDeviceOption[]
	>([]);
	const [selectedMicrophoneId, setSelectedMicrophoneId] =
		React.useState("default");
	const selectedIdRef = React.useRef("default");
	const requestedIdRef = React.useRef("default");
	const [deviceSwitchNotice, setDeviceSwitchNotice] = React.useState<
		"switched" | "fallback" | null
	>(null);
	const [activeDeviceId, setActiveDeviceId] = React.useState<string>();
	const [permissionState, setPermissionState] =
		React.useState<MicrophonePermissionState>("unknown");
	const [deviceStatus, setDeviceStatus] =
		React.useState<MicrophoneDeviceStatus>("idle");
	const [showDeviceSwitchNotice, setShowDeviceSwitchNotice] =
		React.useState(false);
	const [error, setError] = React.useState<Error | null>(null);
	const permissionStateRef = React.useRef<MicrophonePermissionState>("unknown");
	const lastDeviceKeyRef = React.useRef<string | undefined>(undefined);
	const rtcSessionRef = React.useRef<GroupRtcSession | null>(null);
	const revisionRef = React.useRef(0);
	const switchQueueRef = React.useRef<Promise<void>>(Promise.resolve());
	const noticeTimerRef = React.useRef<
		ReturnType<typeof setTimeout> | undefined
	>(undefined);

	const clearNotice = React.useCallback(() => {
		clearTimeout(noticeTimerRef.current);
		setShowDeviceSwitchNotice(false);
		setDeviceSwitchNotice(null);
	}, []);

	const refresh = React.useCallback(
		async (forceRebind = false, notifySwitch = false, selection?: string) => {
			if (selection !== undefined) requestedIdRef.current = selection;
			const revision = ++revisionRef.current;
			const session = rtcSessionRef.current;
			const isCurrent = () =>
				revision === revisionRef.current && session === rtcSessionRef.current;
			try {
				const devices = await enumerateMicrophones();
				if (!isCurrent()) return false;
				setMicrophoneDevices(devices);
				if (permissionStateRef.current === "denied") {
					clearNotice();
					setDeviceStatus("permission-denied");
					return false;
				}
				let selectedId = requestedIdRef.current;
				const missing =
					selectedId !== "default" &&
					!devices.some((device) => device.deviceId === selectedId);
				// Permission-limited enumeration cannot establish that a selected input was removed.
				if (
					missing &&
					permissionStateRef.current !== "granted" &&
					!devices.some((device) => device.deviceId && device.label)
				) {
					clearNotice();
					setDeviceStatus("idle");
					return false;
				}
				if (missing && selection !== undefined)
					throw new Error("Microphone unavailable");
				if (missing) {
					selectedId = "default";
					requestedIdRef.current = selectedId;
					selectedIdRef.current = selectedId;
					setSelectedMicrophoneId(selectedId);
					setActiveDeviceId(undefined);
				}
				const target = resolveMicrophoneTarget(devices, selectedId);
				if (!target.activeDeviceId) {
					setActiveDeviceId(undefined);
					clearNotice();
					setDeviceStatus("idle");
					setError(
						permissionStateRef.current === "granted"
							? new Error("No microphone available")
							: null,
					);
					return false;
				}
				const changed =
					target.deviceKey !== undefined &&
					lastDeviceKeyRef.current !== undefined &&
					lastDeviceKeyRef.current !== target.deviceKey;
				const manualChanged = selectedId !== selectedIdRef.current;
				const mustBind =
					selection !== undefined ||
					missing ||
					manualChanged ||
					(selectedId === "default"
						? forceRebind || changed
						: forceRebind && !notifySwitch);
				if (session && mustBind) {
					clearNotice();
					setDeviceStatus("switching");
					const deviceId = target.activeDeviceId;
					const switchOperation = switchQueueRef.current
						.catch(() => undefined)
						.then(async () => {
							if (isCurrent()) await session.setMicrophoneDevice(deviceId);
						});
					switchQueueRef.current = switchOperation.catch(() => undefined);
					await switchOperation;
					if (!isCurrent()) return false;
				}
				selectedIdRef.current = selectedId;
				setSelectedMicrophoneId(selectedId);
				setActiveDeviceId(target.activeDeviceId);
				lastDeviceKeyRef.current = target.deviceKey;
				setDeviceStatus("ready");
				setError(null);
				if (
					notifySwitch &&
					(missing || manualChanged || (changed && selectedId === "default")) &&
					permissionStateRef.current !== "prompt"
				) {
					clearTimeout(noticeTimerRef.current);
					setDeviceSwitchNotice(missing ? "fallback" : "switched");
					setShowDeviceSwitchNotice(true);
					noticeTimerRef.current = setTimeout(() => {
						setShowDeviceSwitchNotice(false);
						setDeviceSwitchNotice(null);
					}, 2000);
				}
				return true;
			} catch (caughtError) {
				if (!isCurrent()) return false;
				requestedIdRef.current = selectedIdRef.current;
				clearNotice();
				setDeviceStatus("device-error");
				setError(
					caughtError instanceof Error || caughtError instanceof DOMException
						? caughtError
						: new Error("Failed to switch microphone"),
				);
				return false;
			}
		},
		[clearNotice],
	);

	React.useEffect(() => {
		const mediaDevices =
			typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
		const handleDeviceChange = () => {
			void refresh(true, true);
		};
		void refresh();
		mediaDevices?.addEventListener("devicechange", handleDeviceChange);
		return () => {
			revisionRef.current += 1;
			clearTimeout(noticeTimerRef.current);
			mediaDevices?.removeEventListener("devicechange", handleDeviceChange);
		};
	}, [refresh]);

	React.useEffect(() => {
		let active = true;
		let microphonePermission: PermissionStatus | undefined;
		const handlePermissionChange = () => {
			if (!active || !microphonePermission) return;
			const nextState = microphonePermission.state;
			revisionRef.current += 1;
			permissionStateRef.current = nextState;
			setPermissionState(nextState);
			clearNotice();
			if (nextState === "denied") {
				setDeviceStatus("permission-denied");
				setError(new Error("Microphone permission denied"));
				void rtcSessionRef.current?.setMicrophoneMuted(true);
			} else {
				void refresh(nextState === "granted");
			}
		};
		const subscribe = async () => {
			if (typeof navigator === "undefined" || !navigator.permissions) return;
			try {
				microphonePermission = await navigator.permissions.query({
					name: "microphone" as PermissionName,
				});
				if (!active) return;
				handlePermissionChange();
				microphonePermission.addEventListener("change", handlePermissionChange);
			} catch {
				if (active) setPermissionState("unknown");
			}
		};
		void subscribe();
		return () => {
			active = false;
			microphonePermission?.removeEventListener(
				"change",
				handlePermissionChange,
			);
		};
	}, [clearNotice, refresh]);

	const requestMicrophonePermission = React.useCallback(async () => {
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
			for (const track of stream.getTracks()) track.stop();
			permissionStateRef.current = "granted";
			setPermissionState("granted");
			await refresh(true);
		} catch (caughtError) {
			const permissionError =
				caughtError instanceof Error || caughtError instanceof DOMException
					? caughtError
					: new Error("Microphone permission denied");
			const denied =
				permissionError.name === "NotAllowedError" ||
				permissionError.name === "SecurityError";
			revisionRef.current += 1;
			clearNotice();
			if (denied) {
				permissionStateRef.current = "denied";
				setPermissionState("denied");
			}
			setDeviceStatus(denied ? "permission-denied" : "device-error");
			setError(permissionError);
			throw permissionError;
		}
	}, [clearNotice, refresh]);

	const attachRtcSession = React.useCallback(
		(session: GroupRtcSession | null) => {
			revisionRef.current += 1;
			rtcSessionRef.current = session;
			clearNotice();
			if (session) void refresh(true);
		},
		[clearNotice, refresh],
	);

	return {
		microphoneDevices,
		selectedMicrophoneId,
		deviceSwitchNotice,
		selectMicrophoneDevice: (id: string) => refresh(true, true, id),
		activeDeviceId,
		permissionState,
		deviceStatus,
		showDeviceSwitchNotice,
		error,
		requestMicrophonePermission,
		attachRtcSession,
		retry: async () => {
			await refresh(true);
		},
	};
};
