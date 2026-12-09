import { useEffect, useRef, useState } from "react";
import { ERROR_CODES, useT } from "#/lib/i18n";
import {
	ApiError,
	requestMobileViewerRtmToken,
	requestMobileViewerSession,
} from "#/lib/stt-group/client/api";
import { resolveMobileRoomSession } from "#/lib/stt-group/client/mobile-room";
import type {
	SttRoomMember,
	SttRoomMetadata,
	SubtitleLine,
} from "#/lib/stt-group/domain";
import type {
	MobileViewerPageState,
	MobileViewerSessionResponse,
} from "#/lib/stt-group/mobile-viewer";
import { reduceSubtitleMessage } from "#/lib/stt-group/subtitles";
import {
	connectMobileViewer,
	type MobileViewerConnection,
} from "#/routes/-mobile-viewer-connection";

export function useMobileViewer(channelName: string, legacyToken: string) {
	const t = useT();
	const translate = useRef(t);
	translate.current = t;
	const [state, setState] = useState<MobileViewerPageState>(
		channelName || legacyToken ? "connecting" : "expired",
	);
	const [session, setSession] = useState<MobileViewerSessionResponse | null>(
		null,
	);
	const [lines, setLines] = useState<SubtitleLine[]>([]);
	const [members, setMembers] = useState<SttRoomMember[]>([]);
	const [errorMessage, setErrorMessage] = useState<string>();
	useEffect(() => {
		setLines([]);
		setMembers([]);
		setSession(null);
		setErrorMessage(undefined);
		if (!channelName && !legacyToken) {
			setState("expired");
			return;
		}
		let cancelled = false;
		let version = 0;
		let connecting = false;
		let checking = false;
		let renewing = false;
		let hasConnected = false;
		let active: MobileViewerConnection | undefined;
		let descriptor = "";
		let credential = legacyToken;
		let renderedSessionId = "";
		let removeListeners = () => {};
		const release = async () => {
			removeListeners();
			removeListeners = () => {};
			const current = active;
			active = undefined;
			await Promise.allSettled([
				current?.rtcSession.leave(),
				current?.rtmSession?.leave(),
			]);
		};
		const finish = async () => {
			if (cancelled) return;
			version += 1;
			setState("ended");
			setErrorMessage(undefined);
			await release();
		};
		const fail = (error: unknown) => {
			if (cancelled) return;
			const code = error instanceof ApiError ? error.errorCode : undefined;
			const message = error instanceof Error ? error.message : "";
			if (code === ERROR_CODES.ROOM_ENDED || message === "ROOM_UNAVAILABLE") {
				setState(hasConnected ? "ended" : "error");
				setErrorMessage(translate.current("mobile.roomUnavailable"));
			} else if (!channelName && code === ERROR_CODES.VIEWER_LINK_INVALID) {
				setState("expired");
			} else {
				setState(hasConnected ? "reconnecting" : "error");
				setErrorMessage(
					translate.current(
						message === "ROOM_CONFLICT"
							? "mobile.roomConflict"
							: message === "ROOM_NOT_READY"
								? "mobile.roomNotReady"
								: "mobile.roomLookupFailed",
					),
				);
			}
		};
		const onMetadata = (metadata: SttRoomMetadata) => {
			if (cancelled || connecting || !active) return;
			if (metadata.status === "end") {
				void finish();
				return;
			}
			if (
				channelName &&
				metadata.status === "start" &&
				(metadata.sessionId !== active.sessionResponse.sessionId ||
					(metadata.viewerDescriptor &&
						metadata.viewerDescriptor !== descriptor))
			)
				void connect();
		};
		const renew = async () => {
			if (cancelled || renewing || connecting || !active || !descriptor) return;
			renewing = true;
			const current = active;
			try {
				const next = await requestMobileViewerSession({
					descriptor,
					channelName,
					viewerToken: credential,
				});
				if (cancelled || active !== current) return;
				if (!next.viewerToken) throw new Error("Missing viewer token");
				if (
					next.uid !== current.sessionResponse.uid ||
					next.sessionId !== current.sessionResponse.sessionId
				)
					throw new Error("Viewer identity changed during renewal");
				if (next.token) await current.rtcSession.client.renewToken(next.token);
				const rtm = await requestMobileViewerRtmToken({
					viewerToken: next.viewerToken,
					userId: next.uid,
				}).catch(() => null);
				if (cancelled || active !== current) return;
				if (rtm?.token) await current.rtmSession?.renewToken?.(rtm.token);
				credential = next.viewerToken;
				current.sessionResponse = next;
				setSession(next);
			} catch (error) {
				fail(error);
			} finally {
				renewing = false;
			}
		};
		const connect = async () => {
			if (cancelled || connecting) return;
			connecting = true;
			const currentVersion = ++version;
			try {
				setState(hasConnected ? "reconnecting" : "connecting");
				setErrorMessage(undefined);
				let response: MobileViewerSessionResponse | undefined;
				let nextDescriptor = "";
				let nextCredential = legacyToken;
				if (channelName) {
					const resolved = await resolveMobileRoomSession(channelName);
					response = resolved.session;
					nextDescriptor = resolved.descriptor;
					nextCredential = resolved.session.viewerToken;
				}
				if (cancelled || version !== currentVersion) return;
				if (response && renderedSessionId !== response.sessionId) setLines([]);
				await release();
				if (cancelled || version !== currentVersion) return;
				const connection = await connectMobileViewer({
					viewerToken: nextCredential,
					session: response,
					onSubtitle: (message, context) => {
						if (!cancelled && version === currentVersion)
							setLines((lines) =>
								reduceSubtitleMessage(
									lines,
									message,
									Date.now(),
									context.subtitleRenderMode,
								),
							);
					},
					onMembers: (value) => {
						if (!cancelled && version === currentVersion) setMembers(value);
					},
					onMetadata: (value) => {
						if (!cancelled && version === currentVersion) onMetadata(value);
					},
				});
				if (cancelled || version !== currentVersion) {
					await Promise.allSettled([
						connection.rtcSession.leave(),
						connection.rtmSession?.leave(),
					]);
					return;
				}
				renderedSessionId = connection.sessionResponse.sessionId;
				active = connection;
				descriptor = nextDescriptor;
				credential = nextCredential;
				hasConnected = true;
				setSession(connection.sessionResponse);
				setState("live");
				const onState = (state: string) => {
					if (!cancelled && active === connection)
						setState(state === "CONNECTED" ? "live" : "reconnecting");
				};
				const onExpiry = () => {
					void renew();
				};
				connection.rtcSession.client.on("connection-state-change", onState);
				connection.rtcSession.client.on(
					"token-privilege-will-expire",
					onExpiry,
				);
				removeListeners = () => {
					connection.rtcSession.client.off("connection-state-change", onState);
					connection.rtcSession.client.off(
						"token-privilege-will-expire",
						onExpiry,
					);
				};
			} catch (error) {
				fail(error);
			} finally {
				connecting = false;
			}
		};
		const check = async () => {
			if (cancelled || connecting || checking) return;
			checking = true;
			try {
				if (!active) {
					await connect();
					return;
				}
				const current = active;
				const metadata = await current.rtmSession
					?.getMetadata?.()
					.catch(() => undefined);
				if (cancelled || current !== active) return;
				if (metadata) {
					onMetadata(metadata);
					if (connecting || current !== active) return;
				}
				if (
					channelName &&
					descriptor &&
					current.sessionResponse.expiresAt - Date.now() < 120_000
				) {
					await renew();
					return;
				}
				await requestMobileViewerSession({
					viewerToken: credential,
					checkOnly: true,
				});
				if (cancelled || active !== current) return;
				if (current.rtcSession.client.connectionState === "DISCONNECTED")
					await connect();
				else if (current.rtcSession.client.connectionState === "CONNECTED") {
					setState("live");
					setErrorMessage(undefined);
				}
			} catch (error) {
				if (
					error instanceof ApiError &&
					error.errorCode === ERROR_CODES.ROOM_ENDED
				)
					await finish();
				else if (
					channelName &&
					error instanceof ApiError &&
					error.errorCode === ERROR_CODES.VIEWER_LINK_INVALID
				)
					await connect();
				else fail(error);
			} finally {
				checking = false;
			}
		};
		const resume = () => {
			if (document.visibilityState !== "hidden") void check();
		};
		const offline = () => {
			if (!cancelled && active) setState("reconnecting");
		};
		window.addEventListener("online", resume);
		window.addEventListener("offline", offline);
		document.addEventListener("visibilitychange", resume);
		const poll = setInterval(() => {
			void check();
		}, 60_000);
		void connect();
		return () => {
			cancelled = true;
			version += 1;
			clearInterval(poll);
			window.removeEventListener("online", resume);
			window.removeEventListener("offline", offline);
			document.removeEventListener("visibilitychange", resume);
			void release();
		};
	}, [channelName, legacyToken]);
	return { state, session, lines, members, errorMessage };
}
