export type ConnectionState =
	| "idle"
	| "connecting"
	| "waiting"
	| "receiving"
	| "reconnecting"
	| "failed"
	| "ended";
export type ConnectionEvent =
	| "connect"
	| "connected"
	| "caption"
	| "lost"
	| "failed"
	| "ended"
	| "disconnect";

export function transitionConnection(
	state: ConnectionState,
	event: ConnectionEvent,
): ConnectionState {
	if (event === "disconnect") return "idle";
	if (event === "connect") return "connecting";
	if (state === "idle" || state === "ended" || state === "failed") return state;
	if (event === "ended") return "ended";
	if (event === "failed") return "failed";
	if (event === "connected") return state === "receiving" ? state : "waiting";
	if (event === "caption") return "receiving";
	if (event === "lost") return state === "connecting" ? state : "reconnecting";
	return state;
}
