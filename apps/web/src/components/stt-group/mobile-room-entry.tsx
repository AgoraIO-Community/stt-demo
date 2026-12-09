import * as React from "react";
import { useT } from "#/lib/i18n";
import { isValidChannelName } from "#/lib/stt-group/domain";

export function MobileRoomEntry({
	onJoin,
}: {
	onJoin: (channelName: string) => Promise<void>;
}) {
	const t = useT();
	const [room, setRoom] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<
		"roomInvalid" | "roomUnavailable" | "roomLookupFailed" | null
	>(null);
	const joining = React.useRef(false);
	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (joining.current) return;
		if (!isValidChannelName(room)) {
			setError("roomInvalid");
			return;
		}
		joining.current = true;
		setBusy(true);
		setError(null);
		try {
			await onJoin(room.trim());
		} catch (error) {
			setError(
				error instanceof Error && error.message === "ROOM_UNAVAILABLE"
					? "roomUnavailable"
					: "roomLookupFailed",
			);
		} finally {
			joining.current = false;
			setBusy(false);
		}
	};
	return (
		<main className="mobile-room-entry">
			<section className="mobile-room-card" aria-labelledby="mobile-room-title">
				<p className="mobile-room-eyebrow">{t("mobile.liveCaptions")}</p>
				<h1 id="mobile-room-title">{t("mobile.joinRoom")}</h1>
				<p>{t("mobile.roomEntryHint")}</p>
				<form onSubmit={submit}>
					<label htmlFor="mobile-room-number">{t("mobile.roomNumber")}</label>
					<input
						id="mobile-room-number"
						autoComplete="off"
						autoCapitalize="none"
						spellCheck={false}
						maxLength={64}
						value={room}
						placeholder={t("mobile.roomPlaceholder")}
						disabled={busy}
						aria-invalid={Boolean(error)}
						aria-describedby={error ? "mobile-room-error" : undefined}
						onChange={(event) => {
							setRoom(event.target.value);
							setError(null);
						}}
					/>
					{error ? (
						<p id="mobile-room-error" role="alert">
							{t(`mobile.${error}`)}
						</p>
					) : null}
					<button type="submit" disabled={busy} aria-busy={busy}>
						{t(busy ? "mobile.roomConnecting" : "mobile.joinRoom")}
					</button>
				</form>
			</section>
		</main>
	);
}
