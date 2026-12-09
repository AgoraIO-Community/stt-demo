import type { MediaDeviceOption } from "./rtc-client";

export type MicrophoneDeviceStatus =
	| "idle"
	| "ready"
	| "switching"
	| "permission-denied"
	| "device-error";

export const resolveMicrophoneTarget = (
	devices: MediaDeviceOption[],
	selectedId = "default",
) => {
	const device =
		(selectedId !== "default"
			? devices.find((candidate) => candidate.deviceId === selectedId)
			: undefined) ??
		devices.find((candidate) => candidate.deviceId === "default") ??
		devices[0];

	return {
		activeDeviceId: device?.deviceId,
		deviceKey:
			device &&
			(device.groupId || device.label || device.deviceId !== "default")
				? JSON.stringify([device.deviceId, device.groupId ?? "", device.label])
				: undefined,
	};
};
