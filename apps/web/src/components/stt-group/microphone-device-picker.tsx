import { Check, ChevronDown } from "lucide-react";
import * as React from "react";
import { useDismissibleLayer } from "#/hooks/use-dismissible-layer";
import { useT } from "#/lib/i18n";
import type { MediaDeviceController } from "#/lib/stt-group/client/use-media-device-controller";

export type MicrophoneDevicePickerProps = Pick<
	MediaDeviceController,
	| "microphoneDevices"
	| "selectedMicrophoneId"
	| "activeDeviceId"
	| "permissionState"
	| "deviceStatus"
	| "selectMicrophoneDevice"
	| "requestMicrophonePermission"
>;

export function MicrophoneDevicePicker({
	control,
	busy = false,
	variant = "menu",
}: {
	control: MicrophoneDevicePickerProps;
	busy?: boolean;
	variant?: "menu" | "select";
}) {
	const t = useT();
	const [open, setOpen] = React.useState(false);
	const [authorizing, setAuthorizing] = React.useState(false);
	const [selecting, setSelecting] = React.useState(false);
	const triggerRef = React.useRef<HTMLButtonElement>(null);
	const restoreFocusRef = React.useRef(false);
	const ref = useDismissibleLayer({ open, onDismiss: () => setOpen(false) });
	const switching = selecting || control.deviceStatus === "switching";
	const disabled = busy || switching || authorizing;
	const needsPermission =
		control.permissionState === "denied" ||
		(control.permissionState !== "granted" &&
			!control.microphoneDevices.some((device) => device.label));
	const devices = control.microphoneDevices.filter(
		(device) => device.deviceId && device.deviceId !== "default",
	);
	const active =
		control.microphoneDevices.find(
			(device) =>
				device.deviceId ===
				(control.selectedMicrophoneId === "default"
					? control.activeDeviceId
					: "default"),
		) ?? control.microphoneDevices[0];
	const options = [
		{
			deviceId: "default",
			label: active?.label
				? `${t("prestart.automaticMicrophone")} · ${active.label}`
				: t("prestart.automaticMicrophone"),
		},
		...devices.map((device, index) => ({
			...device,
			label:
				device.label || t("prestart.unnamedMicrophone", { number: index + 1 }),
		})),
	];
	React.useEffect(() => {
		if (open)
			ref.current
				?.querySelector<HTMLButtonElement>(
					'[aria-checked="true"], .stt-control-dock__device-option:not(:disabled)',
				)
				?.focus();
	}, [open, ref]);
	React.useEffect(() => {
		if (!open && !disabled && restoreFocusRef.current) {
			restoreFocusRef.current = false;
			triggerRef.current?.focus();
		}
	}, [open, disabled]);
	const authorize = async () => {
		setAuthorizing(true);
		try {
			await control.requestMicrophonePermission();
		} catch {
			/* The controller reports permission errors through the existing media status. */
		} finally {
			setAuthorizing(false);
		}
	};
	const select = async (id: string) => {
		setSelecting(true);
		try {
			if (await control.selectMicrophoneDevice(id)) {
				restoreFocusRef.current = true;
				setOpen(false);
			}
		} finally {
			setSelecting(false);
		}
	};
	const permissionButton = (
		<button
			type="button"
			className="stt-control-dock__device-option"
			disabled={disabled}
			onClick={() => void authorize()}
		>
			{authorizing
				? t("prestart.authorizingMicrophone")
				: t("prestart.authorizeMicrophone")}
		</button>
	);
	const status = switching
		? t("prestart.switchingMicrophone")
		: control.deviceStatus === "device-error"
			? t("prestart.microphoneSwitchFailed")
			: needsPermission
				? null
				: !control.microphoneDevices.length
					? t("prestart.noMicrophones")
					: null;
	if (variant === "select")
		return (
			<div className="stt-device-setup-card__select">
				{needsPermission ? (
					permissionButton
				) : (
					<label className="device-select-shell">
						<span className="sr-only">{t("prestart.microphoneDevice")}</span>
						<select
							className="device-select"
							aria-label={t("prestart.microphoneDevice")}
							value={control.selectedMicrophoneId}
							disabled={disabled || !control.microphoneDevices.length}
							onChange={(event) => void select(event.target.value)}
						>
							{options.map((device) => (
								<option key={device.deviceId} value={device.deviceId}>
									{device.label}
								</option>
							))}
						</select>
						<ChevronDown size={12} aria-hidden="true" />
					</label>
				)}
				{status ? (
					<output className="stt-microphone-device-status" aria-live="polite">
						{status}
					</output>
				) : null}
			</div>
		);
	return (
		<div className="stt-control-dock__microphone-cluster" ref={ref}>
			<button
				ref={triggerRef}
				className="stt-control-dock__device-trigger"
				type="button"
				aria-label={t("dock.selectMicrophoneDevice")}
				title={
					switching
						? t("prestart.switchingMicrophone")
						: t("dock.selectMicrophoneDevice")
				}
				aria-haspopup="menu"
				aria-expanded={open}
				disabled={disabled}
				onClick={() => setOpen(!open)}
			>
				<ChevronDown size={13} />
			</button>
			{open ? (
				<div
					className="stt-control-dock__device-menu"
					role="menu"
					aria-label={t("prestart.microphoneDevice")}
					aria-busy={switching}
					onKeyDown={(event) => {
						if (event.key === "Escape") {
							setOpen(false);
							triggerRef.current?.focus();
						}
						if (event.key === "Tab") setOpen(false);
						if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key))
							return;
						event.preventDefault();
						const items = Array.from(
							event.currentTarget.querySelectorAll<HTMLButtonElement>(
								"button:not(:disabled)",
							),
						);
						const current = items.indexOf(
							document.activeElement as HTMLButtonElement,
						);
						const next =
							event.key === "Home"
								? 0
								: event.key === "End"
									? items.length - 1
									: (current +
											(event.key === "ArrowDown" ? 1 : -1) +
											items.length) %
										items.length;
						items[next]?.focus();
					}}
				>
					{needsPermission
						? permissionButton
						: options.map((device) => (
								<button
									key={device.deviceId}
									type="button"
									className="stt-control-dock__device-option"
									role="menuitemradio"
									aria-checked={
										device.deviceId === control.selectedMicrophoneId
									}
									disabled={disabled || !control.microphoneDevices.length}
									title={device.label}
									onClick={() => void select(device.deviceId)}
								>
									<span>{device.label}</span>
									{device.deviceId === control.selectedMicrophoneId ? (
										<Check size={14} aria-hidden="true" />
									) : null}
								</button>
							))}
					{status ? (
						<output className="stt-microphone-device-status" aria-live="polite">
							{status}
						</output>
					) : null}
				</div>
			) : null}
		</div>
	);
}
