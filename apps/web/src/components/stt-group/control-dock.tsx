import {
	ChevronDown,
	Mic,
	MicOff,
	Monitor,
	Phone,
	Video,
	VideoOff,
} from "lucide-react";
import * as React from "react";
import { useDismissibleLayer } from "#/hooks/use-dismissible-layer";
import { useT } from "#/lib/i18n";
import type { MediaDeviceOption } from "#/lib/stt-group/client/rtc-client";
import {
	MicrophoneDevicePicker,
	type MicrophoneDevicePickerProps,
} from "./microphone-device-picker";
export type ControlDockProps = {
	visible: boolean;
	microphoneControl?: MicrophoneDevicePickerProps;
	microphoneMuted: boolean;
	mediaAudioActive?: boolean;
	onToggleMediaAudio?: () => void;
	cameraEnabled: boolean;
	busy: boolean;
	canStop: boolean;
	cameraDevices?: MediaDeviceOption[];
	selectedCameraDeviceId?: string;
	onSelectCameraDevice?: (id: string) => void;
	errorMessage?: string | null;
	onToggleMicrophone: () => void;
	onToggleCamera: () => void;
	onStop: () => void;
};
export function ControlDock({
	visible,
	microphoneControl,
	microphoneMuted,
	mediaAudioActive = false,
	onToggleMediaAudio,
	cameraEnabled,
	busy,
	canStop,
	cameraDevices = [],
	selectedCameraDeviceId,
	onSelectCameraDevice,
	errorMessage,
	onToggleMicrophone,
	onToggleCamera,
	onStop,
}: ControlDockProps) {
	const t = useT();
	const [open, setOpen] = React.useState(false);
	const ref = useDismissibleLayer({ open, onDismiss: () => setOpen(false) });
	if (!visible) return null;
	return (
		<div
			className="dock stt-control-dock stt-control-dock--session"
			role="toolbar"
			aria-label={t("dock.toolbar")}
		>
			{errorMessage ? (
				<output className="dock-media-status" aria-live="polite">
					{errorMessage}
				</output>
			) : null}
			<div className="dock-cluster">
				<button
					className={microphoneMuted ? "dock-btn" : "dock-btn active"}
					type="button"
					aria-label={microphoneMuted ? t("dock.unmute") : t("dock.mute")}
					aria-pressed={!microphoneMuted}
					disabled={busy}
					onClick={onToggleMicrophone}
				>
					{microphoneMuted ? <MicOff /> : <Mic />}
				</button>
				{microphoneControl ? (
					<MicrophoneDevicePicker control={microphoneControl} busy={busy} />
				) : null}
			</div>
			{onToggleMediaAudio ? (
				<button
					type="button"
					className={mediaAudioActive ? "dock-btn active" : "dock-btn"}
					aria-label={
						mediaAudioActive ? t("mediaAudio.stop") : t("mediaAudio.start")
					}
					title={
						mediaAudioActive ? t("mediaAudio.stop") : t("mediaAudio.start")
					}
					aria-pressed={mediaAudioActive}
					disabled={busy}
					onClick={onToggleMediaAudio}
				>
					<Monitor />
				</button>
			) : null}
			<div className="dock-cluster" ref={ref}>
				<button
					className={cameraEnabled ? "dock-btn active" : "dock-btn"}
					type="button"
					aria-label={
						cameraEnabled ? t("dock.disableCamera") : t("dock.enableCamera")
					}
					aria-pressed={cameraEnabled}
					disabled={busy}
					onClick={onToggleCamera}
				>
					{cameraEnabled ? <Video fill="currentColor" /> : <VideoOff />}
				</button>
				<button
					className="stt-control-dock__device-trigger"
					type="button"
					aria-label={t("dock.selectCameraDevice")}
					aria-haspopup="menu"
					aria-expanded={open}
					disabled={busy || !cameraDevices.length}
					onClick={() => setOpen(!open)}
				>
					<ChevronDown size={13} />
				</button>
				{open ? (
					<div
						className="stt-control-dock__device-menu"
						role="menu"
						aria-label={t("prestart.cameraDevice")}
					>
						{cameraDevices.map((device) => (
							<button
								type="button"
								role="menuitemradio"
								aria-checked={device.deviceId === selectedCameraDeviceId}
								key={device.deviceId}
								onClick={() => {
									onSelectCameraDevice?.(device.deviceId);
									setOpen(false);
								}}
							>
								{device.label}
							</button>
						))}
					</div>
				) : null}
			</div>
			{canStop ? (
				<button
					className="dock-btn dock-hangup stt-control-dock__hangup"
					type="button"
					aria-label={t("dock.hangup")}
					disabled={busy}
					onClick={onStop}
				>
					<Phone className="dock-phone-icon" fill="currentColor" />
				</button>
			) : null}
		</div>
	);
}
