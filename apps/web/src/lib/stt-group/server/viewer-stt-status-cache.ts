import { getAgoraServerConfig } from "./env";
import {
	getSttSessionStatus,
	type ShengwangAgentStatusResponse,
} from "./stt-rest";

const TTL_MS = 15_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESULTS = 1_000;
const cacheableStates = new Set([
	"RUNNING",
	"STARTING",
	"RECOVERING",
	"STOPPED",
	"STOPPING",
	"FAILED",
	"IDLE",
]);

const results = new Map<
	string,
	{ response: ShengwangAgentStatusResponse; expiresAt: number }
>();
const pending = new Map<string, Promise<ShengwangAgentStatusResponse>>();

export const getCachedViewerSttStatus = (
	agentId: string,
	config = getAgoraServerConfig(),
): Promise<ShengwangAgentStatusResponse> => {
	if (!agentId) return Promise.reject(new Error("Missing agentId"));
	const key = JSON.stringify([config.sttRestBaseUrl, config.appId, agentId]);
	const cached = results.get(key);
	if (cached && cached.expiresAt > Date.now())
		return Promise.resolve(cached.response);
	results.delete(key);
	const running = pending.get(key);
	if (running) return running;

	const controller = new AbortController();
	let timeout: ReturnType<typeof setTimeout>;
	const deadline = new Promise<never>((_, reject) => {
		timeout = setTimeout(() => {
			const error = new Error("Viewer STT status request timed out");
			reject(error);
			controller.abort(error);
		}, REQUEST_TIMEOUT_MS);
	});
	// Register the shared promise before starting the request. A late result
	// after the deadline cannot enter the cache through this race.
	const request = Promise.race([
		Promise.resolve().then(() =>
			getSttSessionStatus(agentId, config, controller.signal),
		),
		deadline,
	])
		.then((response) => {
			if (!cacheableStates.has(response.status ?? "")) return response;
			const now = Date.now();
			for (const [entryKey, entry] of results) {
				if (entry.expiresAt <= now) results.delete(entryKey);
			}
			if (results.size >= MAX_RESULTS) {
				const oldest = results.keys().next().value;
				if (oldest !== undefined) results.delete(oldest);
			}
			results.set(key, { response, expiresAt: now + TTL_MS });
			return response;
		})
		.finally(() => {
			clearTimeout(timeout);
			pending.delete(key);
		});
	pending.set(key, request);
	return request;
};
