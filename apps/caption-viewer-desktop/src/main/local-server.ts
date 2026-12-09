import { createServer, type IncomingMessage, type Server } from "node:http";
import type { Duplex } from "node:stream";
import WebSocket, { WebSocketServer } from "ws";
import {
	PLUGIN_PORT_END,
	PLUGIN_PORT_START,
	PLUGIN_PROTOCOL_VERSION,
	type PluginDesktopToWebMessage,
	type PluginErrorCode,
	type PluginWebToDesktopMessage,
	parsePluginMessage,
} from "../protocol/plugin-protocol";

export type CaptionLocalServerStatus = "waiting" | "connected" | "reconnecting";

export type CaptionLocalServerOptions = {
	allowedOrigins: string[];
	onMessage: (message: PluginWebToDesktopMessage) => void;
	onStatusChange: (status: CaptionLocalServerStatus) => void;
	getExpectedChannelName: () => string | null;
	heartbeatTimeoutMs?: number;
};

export type CaptionLocalServer = {
	port: number;
	disconnectClients: () => Promise<void>;
	close: () => Promise<void>;
};

const DEFAULT_HEARTBEAT_TIMEOUT_MS = 15_000;
const LOCAL_HOST = "127.0.0.1";

const closeServer = (server: Server) =>
	new Promise<void>((resolve, reject) => {
		server.close((error) => {
			if (error) {
				reject(error);
				return;
			}
			resolve();
		});
	});

const closeWebSocketServer = (server: WebSocketServer) =>
	new Promise<void>((resolve, reject) => {
		server.close((error) => {
			if (error) {
				reject(error);
				return;
			}
			resolve();
		});
	});

const closeWebSocket = (socket: WebSocket) =>
	new Promise<void>((resolve) => {
		if (socket.readyState === WebSocket.CLOSED) {
			resolve();
			return;
		}

		const timeout = setTimeout(() => {
			socket.terminate();
			resolve();
		}, 1000);
		socket.once("close", () => {
			clearTimeout(timeout);
			resolve();
		});
		socket.close();
	});

const sendDesktopMessage = (
	socket: WebSocket,
	message: PluginDesktopToWebMessage,
) => {
	if (socket.readyState === WebSocket.OPEN) {
		socket.send(JSON.stringify(message));
	}
};

const sendError = (
	socket: WebSocket,
	code: PluginErrorCode,
	message: string,
	channelName?: string,
) => {
	sendDesktopMessage(socket, {
		type: "error",
		protocolVersion: PLUGIN_PROTOCOL_VERSION,
		channelName,
		code,
		message,
	});
};

const rejectUpgrade = (socket: Duplex) => {
	socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
	socket.destroy();
};

const listenOnPort = async (server: Server, port: number) =>
	new Promise<void>((resolve, reject) => {
		const onError = (error: Error) => {
			server.off("listening", onListening);
			reject(error);
		};
		const onListening = () => {
			server.off("error", onError);
			resolve();
		};

		server.once("error", onError);
		server.once("listening", onListening);
		server.listen(port, LOCAL_HOST);
	});

const isPortUnavailable = (error: unknown) =>
	typeof error === "object" &&
	error !== null &&
	"code" in error &&
	(error.code === "EADDRINUSE" || error.code === "EACCES");

export const createCaptionLocalServer = async (
	options: CaptionLocalServerOptions,
): Promise<CaptionLocalServer> => {
	const heartbeatTimeoutMs =
		options.heartbeatTimeoutMs ?? DEFAULT_HEARTBEAT_TIMEOUT_MS;
	const allowedOrigins = new Set(options.allowedOrigins);

	for (let port = PLUGIN_PORT_START; port <= PLUGIN_PORT_END; port += 1) {
		const httpServer = createServer((_request, response) => {
			response.writeHead(404);
			response.end();
		});
		const webSocketServer = new WebSocketServer({ noServer: true });

		httpServer.on("upgrade", (request, socket, head) => {
			const origin = request.headers.origin;
			if (typeof origin !== "string" || !allowedOrigins.has(origin)) {
				rejectUpgrade(socket);
				return;
			}

			webSocketServer.handleUpgrade(request, socket, head, (webSocket) => {
				webSocketServer.emit("connection", webSocket, request);
			});
		});

		webSocketServer.on(
			"connection",
			(socket: WebSocket, request: IncomingMessage) => {
				const requestOrigin = request.headers.origin;
				let boundChannelName: string | null = null;
				let ended = false;
				let heartbeatTimer: ReturnType<typeof setTimeout> | undefined;
				let heartbeatTimedOut = false;

				const clearHeartbeatTimer = () => {
					if (heartbeatTimer) {
						clearTimeout(heartbeatTimer);
						heartbeatTimer = undefined;
					}
				};

				const scheduleHeartbeatTimeout = () => {
					clearHeartbeatTimer();
					heartbeatTimer = setTimeout(() => {
						heartbeatTimedOut = true;
						options.onStatusChange("reconnecting");
					}, heartbeatTimeoutMs);
				};

				socket.on("message", (data) => {
					if (ended) return;
					let payload: unknown;
					try {
						payload = JSON.parse(data.toString());
					} catch {
						sendError(socket, "invalid_message", "Message must be valid JSON.");
						socket.close();
						return;
					}

					const message = parsePluginMessage(payload);
					if (!message) {
						sendError(socket, "invalid_message", "Unsupported message shape.");
						socket.close();
						return;
					}

					if (!boundChannelName) {
						if (message.type !== "hello") {
							sendError(
								socket,
								"invalid_message",
								"First message must be hello.",
							);
							socket.close();
							return;
						}
						if (
							message.origin !== requestOrigin ||
							!allowedOrigins.has(message.origin)
						) {
							sendError(
								socket,
								"origin_not_allowed",
								"Message origin is not allowed.",
								message.channelName,
							);
							socket.close();
							return;
						}
						const expectedChannelName = options.getExpectedChannelName();
						if (!expectedChannelName?.trim()) {
							socket.close();
							return;
						}
						if (
							expectedChannelName &&
							message.channelName !== expectedChannelName
						) {
							sendError(
								socket,
								"channel_mismatch",
								"Message channel does not match the selected channel.",
								message.channelName,
							);
							socket.close();
							return;
						}

						boundChannelName = message.channelName;
						options.onMessage(message);
						options.onStatusChange("connected");
						sendDesktopMessage(socket, {
							type: "ack",
							protocolVersion: PLUGIN_PROTOCOL_VERSION,
							channelName: boundChannelName,
							accepted: true,
						});
						scheduleHeartbeatTimeout();
						return;
					}

					if (
						message.channelName !== boundChannelName ||
						options.getExpectedChannelName() !== boundChannelName
					) {
						sendError(
							socket,
							"channel_mismatch",
							"Message channel does not match the bound channel.",
							message.channelName,
						);
						socket.close();
						return;
					}

					options.onMessage(message);
					if (
						message.type === "caption:clear" &&
						message.reason === "session-ended"
					) {
						ended = true;
						clearHeartbeatTimer();
						socket.close();
						return;
					}
					if (message.type === "heartbeat") {
						if (heartbeatTimedOut) {
							heartbeatTimedOut = false;
							options.onStatusChange("connected");
						}
						scheduleHeartbeatTimeout();
					}
				});

				socket.on("close", () => {
					clearHeartbeatTimer();
					if (boundChannelName && !heartbeatTimedOut) {
						options.onStatusChange("waiting");
					}
				});
			},
		);

		try {
			await listenOnPort(httpServer, port);
			options.onStatusChange("waiting");
			return {
				port,
				disconnectClients: async () => {
					await Promise.all(
						Array.from(webSocketServer.clients, closeWebSocket),
					);
					options.onStatusChange("waiting");
				},
				close: async () => {
					await Promise.all(
						Array.from(webSocketServer.clients, closeWebSocket),
					);
					await closeWebSocketServer(webSocketServer);
					await closeServer(httpServer);
				},
			};
		} catch (error) {
			webSocketServer.close();
			httpServer.close();
			if (isPortUnavailable(error) && port < PLUGIN_PORT_END) {
				continue;
			}
			throw error;
		}
	}

	throw new Error(
		`No available caption local server port in ${PLUGIN_PORT_START}-${PLUGIN_PORT_END}.`,
	);
};
