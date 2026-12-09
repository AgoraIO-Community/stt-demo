import type { PluginCaptionPayload } from "./plugin-payload";

export const PLUGIN_PROTOCOL_VERSION = 1;
export const PLUGIN_PORT_START = 17379;
export const PLUGIN_PORT_END = 17389;

export type PluginContentMode = "target" | "both";
export type PluginDisplayRows = 1 | 2 | 3 | "scroll";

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

export type PluginHeartbeatMessage = {
	type: "heartbeat";
	protocolVersion: 1;
	channelName: string;
	sentAt: number;
};

export type PluginCaptionClearMessage = {
	type: "caption:clear";
	protocolVersion: 1;
	channelName: string;
	reason: "session-ended" | "channel-changed" | "manual";
};

export type PluginCaptionRemoveMessage = {
	type: "caption:remove";
	protocolVersion: 1;
	channelName: string;
	lineId: string;
};

export type PluginBridgeMessage =
	| PluginSessionSnapshotMessage
	| PluginCaptionPayload
	| PluginCaptionRemoveMessage
	| PluginCaptionClearMessage;

export type PluginBridgeStatus =
	| "idle"
	| "disabled"
	| "connecting"
	| "connected"
	| "reconnecting"
	| "stopped";

export type PluginBridgeStatusSnapshot = {
	status: PluginBridgeStatus;
	port?: number;
	attempt?: number;
};

export type PluginBridgeConfig = {
	channelName: string;
};

type PluginHelloMessage = {
	type: "hello";
	protocolVersion: 1;
	channelName: string;
	origin: string;
};

type WebSocketLike = {
	readonly readyState: number;
	onopen: ((event: Event) => void) | null;
	onclose: ((event: CloseEvent) => void) | null;
	onerror: ((event: Event) => void) | null;
	onmessage: ((event: MessageEvent) => void) | null;
	send(data: string): void;
	close(): void;
};

type WebSocketConstructor = {
	readonly OPEN: number;
	readonly CONNECTING: number;
	new (url: string): WebSocketLike;
};

export type CaptionPluginBridgeOptions = {
	webSocketCtor?: WebSocketConstructor;
	ports?: readonly number[];
	origin?: string;
	heartbeatIntervalMs?: number;
	reconnectDelayMs?: number;
	now?: () => number;
	setIntervalFn?: typeof globalThis.setInterval;
	clearIntervalFn?: typeof globalThis.clearInterval;
	setTimeoutFn?: typeof globalThis.setTimeout;
	clearTimeoutFn?: typeof globalThis.clearTimeout;
	onStatusChange?: (status: PluginBridgeStatusSnapshot) => void;
};

export type CaptionPluginBridge = {
	configure(config: PluginBridgeConfig): void;
	stop(): void;
	getStatus(): PluginBridgeStatusSnapshot;
	sendSessionSnapshot(
		snapshot: Omit<
			PluginSessionSnapshotMessage,
			"type" | "protocolVersion" | "channelName"
		>,
	): void;
	sendCaption(payload: PluginCaptionPayload): void;
	removeCaption(lineId: string): void;
	clearCaptions(reason: PluginCaptionClearMessage["reason"]): void;
};

const DEFAULT_HEARTBEAT_INTERVAL_MS = 5_000;
const DEFAULT_RECONNECT_DELAY_MS = 1_000;

const buildPortRange = () =>
	Array.from(
		{ length: PLUGIN_PORT_END - PLUGIN_PORT_START + 1 },
		(_, index) => PLUGIN_PORT_START + index,
	);

const resolveDefaultOrigin = () => {
	if (typeof window === "undefined") {
		return "unknown";
	}
	return window.location.origin;
};

const resolveDefaultWebSocketCtor = (): WebSocketConstructor | undefined => {
	if (typeof WebSocket === "undefined") {
		return undefined;
	}
	return WebSocket;
};

export const createCaptionPluginBridge = (
	options: CaptionPluginBridgeOptions = {},
): CaptionPluginBridge => {
	const WebSocketCtor = options.webSocketCtor ?? resolveDefaultWebSocketCtor();
	const ports = [...(options.ports ?? buildPortRange())];
	const origin = options.origin ?? resolveDefaultOrigin();
	const heartbeatIntervalMs =
		options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS;
	const reconnectDelayMs =
		options.reconnectDelayMs ?? DEFAULT_RECONNECT_DELAY_MS;
	const now = options.now ?? Date.now;
	const setIntervalFn =
		options.setIntervalFn ?? globalThis.setInterval.bind(globalThis);
	const clearIntervalFn =
		options.clearIntervalFn ?? globalThis.clearInterval.bind(globalThis);
	const setTimeoutFn =
		options.setTimeoutFn ?? globalThis.setTimeout.bind(globalThis);
	const clearTimeoutFn =
		options.clearTimeoutFn ?? globalThis.clearTimeout.bind(globalThis);

	let config: PluginBridgeConfig | null = null;
	let socket: WebSocketLike | null = null;
	let status: PluginBridgeStatusSnapshot = { status: "idle" };
	let portIndex = 0;
	let stopped = false;
	let openedCurrentSocket = false;
	let handshakeTimer: ReturnType<typeof setTimeoutFn> | null = null;
	let latestSessionSnapshot: PluginSessionSnapshotMessage | null = null;
	let heartbeatTimer: ReturnType<typeof setIntervalFn> | null = null;
	let reconnectTimer: ReturnType<typeof setTimeoutFn> | null = null;

	const setStatus = (next: PluginBridgeStatusSnapshot) => {
		status = next;
		options.onStatusChange?.(status);
	};

	const isEnabled = () =>
		Boolean(WebSocketCtor && config?.channelName.trim() && ports.length > 0);

	const clearHeartbeat = () => {
		if (heartbeatTimer !== null) {
			clearIntervalFn(heartbeatTimer);
			heartbeatTimer = null;
		}
	};

	const clearReconnect = () => {
		if (reconnectTimer !== null) {
			clearTimeoutFn(reconnectTimer);
			reconnectTimer = null;
		}
	};

	const closeSocket = () => {
		if (handshakeTimer !== null) {
			clearTimeoutFn(handshakeTimer);
			handshakeTimer = null;
		}
		const current = socket;
		socket = null;
		if (current) {
			current.onopen = null;
			current.onclose = null;
			current.onerror = null;
			current.onmessage = null;
			current.close();
		}
	};

	const sendRaw = (message: PluginHelloMessage | PluginBridgeMessage) => {
		if (!socket || !WebSocketCtor || socket.readyState !== WebSocketCtor.OPEN) {
			return false;
		}
		socket.send(JSON.stringify(message));
		return true;
	};

	const sendHeartbeat = () => {
		if (!config) {
			return;
		}
		sendRaw({
			type: "heartbeat",
			protocolVersion: PLUGIN_PROTOCOL_VERSION,
			channelName: config.channelName,
			sentAt: now(),
		});
	};

	// Captions are a live stream. Never buffer a disconnected interval.
	const sendLive = (message: PluginBridgeMessage) => {
		if (status.status === "connected") sendRaw(message);
	};

	const scheduleReconnect = (fromStart: boolean) => {
		if (stopped || !isEnabled()) {
			return;
		}
		clearReconnect();
		reconnectTimer = setTimeoutFn(() => {
			reconnectTimer = null;
			if (fromStart) {
				portIndex = 0;
			}
			connect();
		}, reconnectDelayMs);
		setStatus({ status: "reconnecting" });
	};

	function connect() {
		if (stopped || !isEnabled() || !WebSocketCtor || !config) {
			setStatus({ status: "disabled" });
			return;
		}
		if (socket?.readyState === WebSocketCtor.OPEN) {
			return;
		}
		if (socket?.readyState === WebSocketCtor.CONNECTING) {
			return;
		}

		clearReconnect();
		clearHeartbeat();
		closeSocket();

		if (portIndex >= ports.length) {
			scheduleReconnect(true);
			return;
		}

		const attempt = portIndex + 1;
		const port = ports[portIndex];
		portIndex += 1;
		openedCurrentSocket = false;
		setStatus({ status: "connecting", port, attempt });

		const nextSocket = new WebSocketCtor(`ws://127.0.0.1:${port}`);
		socket = nextSocket;

		nextSocket.onopen = () => {
			if (socket !== nextSocket || !config) {
				return;
			}
			sendRaw({
				type: "hello",
				protocolVersion: PLUGIN_PROTOCOL_VERSION,
				channelName: config.channelName,
				origin,
			});
			handshakeTimer = setTimeoutFn(() => {
				if (socket !== nextSocket || openedCurrentSocket) return;
				closeSocket();
				connect();
			}, 2000);
		};
		nextSocket.onmessage = (event) => {
			if (socket !== nextSocket || !config || openedCurrentSocket) return;
			let message: Record<string, unknown>;
			try {
				message = JSON.parse(String(event.data));
			} catch {
				return;
			}
			if (!message || typeof message !== "object") return;
			if (message.type === "error") {
				closeSocket();
				connect();
				return;
			}
			if (
				message.type !== "ack" ||
				message.protocolVersion !== PLUGIN_PROTOCOL_VERSION ||
				message.channelName !== config.channelName ||
				message.accepted !== true
			)
				return;
			if (handshakeTimer !== null) clearTimeoutFn(handshakeTimer);
			handshakeTimer = null;
			openedCurrentSocket = true;
			if (latestSessionSnapshot?.channelName === config.channelName)
				sendRaw(latestSessionSnapshot);
			sendHeartbeat();
			heartbeatTimer = setIntervalFn(sendHeartbeat, heartbeatIntervalMs);
			setStatus({ status: "connected", port, attempt });
		};

		nextSocket.onerror = () => {
			if (socket !== nextSocket || openedCurrentSocket) {
				return;
			}
			closeSocket();
			connect();
		};

		nextSocket.onclose = () => {
			if (socket !== nextSocket) {
				return;
			}
			closeSocket();
			clearHeartbeat();
			if (openedCurrentSocket) {
				scheduleReconnect(true);
				return;
			}
			connect();
		};
	}

	return {
		configure(nextConfig) {
			const normalizedConfig = {
				channelName: nextConfig.channelName.trim(),
			};
			const channelChanged =
				config?.channelName !== normalizedConfig.channelName;
			const changed = channelChanged;
			config = normalizedConfig;
			stopped = false;
			if (channelChanged) {
				latestSessionSnapshot = null;
			}

			if (!changed) {
				if (!socket && !reconnectTimer) {
					connect();
				}
				return;
			}

			portIndex = 0;
			clearReconnect();
			clearHeartbeat();
			closeSocket();

			if (!isEnabled()) {
				setStatus({ status: "disabled" });
				return;
			}

			connect();
		},
		stop() {
			stopped = true;
			latestSessionSnapshot = null;
			clearReconnect();
			clearHeartbeat();
			closeSocket();
			setStatus({ status: "stopped" });
		},
		getStatus() {
			return status;
		},
		sendSessionSnapshot(snapshot) {
			if (!config?.channelName) {
				return;
			}
			latestSessionSnapshot = {
				type: "session:snapshot",
				protocolVersion: PLUGIN_PROTOCOL_VERSION,
				channelName: config.channelName,
				...snapshot,
			};
			if (status.status === "connected") {
				sendRaw(latestSessionSnapshot);
			}
		},
		sendCaption(payload) {
			if (!config?.channelName || payload.channelName !== config.channelName) {
				return;
			}
			sendLive(payload);
		},
		removeCaption(lineId) {
			if (!config?.channelName || !lineId) {
				return;
			}
			sendLive({
				type: "caption:remove",
				protocolVersion: PLUGIN_PROTOCOL_VERSION,
				channelName: config.channelName,
				lineId,
			});
		},
		clearCaptions(reason) {
			if (!config?.channelName) {
				return;
			}
			sendLive({
				type: "caption:clear",
				protocolVersion: PLUGIN_PROTOCOL_VERSION,
				channelName: config.channelName,
				reason,
			});
		},
	};
};
