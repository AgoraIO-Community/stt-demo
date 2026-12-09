import type AgoraRTM from "agora-rtm";
import type { RTMEvents } from "agora-rtm";
import { AGORA_RTM_CHANNEL_TYPE } from "../domain";

type Rtm = InstanceType<typeof AgoraRTM.RTM>;

// Keep the existing operation queues. This only guards reuse of a released lock.
export function trackLockReleases(
	rtm: Rtm,
	channelName: string,
	userId: string,
	onFailure: (error: Error, lockName: string) => void,
) {
	let disposed = false;
	const owners = new Map<string, string>();
	const pending = new Map<
		string,
		{
			done: Promise<Error | undefined>;
			acknowledge: () => void;
			confirm: () => void;
			fail: () => void;
		}
	>();
	const onLock = (event: RTMEvents.LockEvent) => {
		if (
			event.channelName !== channelName ||
			event.channelType !== AGORA_RTM_CHANNEL_TYPE
		)
			return;
		if (event.eventType === "ACQUIRED") {
			owners.set(event.lockName, event.owner);
		} else if (event.eventType === "RELEASED") {
			// SDK 2.3.0 leaves publisher empty; the preceding owner identifies release.
			if (owners.get(event.lockName) === userId)
				pending.get(event.lockName)?.confirm();
			owners.delete(event.lockName);
		} else if (event.eventType === "EXPIRED" || event.eventType === "REMOVED") {
			owners.delete(event.lockName);
		}
	};
	rtm.addEventListener("lock", onLock);

	const invalidate = () => {
		for (const release of pending.values()) release.fail();
		owners.clear();
	};
	return {
		wait: async (lockName: string) => {
			const error = await pending.get(lockName)?.done;
			if (error) throw error;
		},
		release: async (lockName: string) => {
			let complete!: (error?: Error) => void;
			const done = new Promise<Error | undefined>((resolve) => {
				complete = resolve;
			});
			let settled = false;
			let acknowledged = false;
			let confirmed = false;
			const finish = (error?: Error) => {
				if (settled) return;
				settled = true;
				clearTimeout(timer);
				// Retain failed barriers: operation-queue catch handlers cannot reset them.
				if (!error) pending.delete(lockName);
				complete(error);
				if (error) onFailure(error, lockName);
			};
			const fail = () =>
				finish(
					Object.assign(
						new Error(
							"Room lock release could not be confirmed. Please leave and rejoin.",
						),
						{ name: "RtmLockReleaseError" },
					),
				);
			const timer = setTimeout(fail, 5000);
			if (disposed) confirmed = true;
			const release = {
				done,
				acknowledge: () => {
					acknowledged = true;
					if (confirmed) finish();
				},
				confirm: () => {
					confirmed = true;
					if (acknowledged) finish();
				},
				fail,
			};
			pending.set(lockName, release);
			// Register before calling the SDK; RELEASED may precede the API response.
			const request = Promise.resolve()
				.then(() =>
					rtm.lock.releaseLock(channelName, AGORA_RTM_CHANNEL_TYPE, lockName),
				)
				.then(release.acknowledge, fail);
			// Business success is preserved. Only the next acquisition waits for confirmation.
			await Promise.race([request, done]);
		},
		invalidate,
		dispose: () => {
			disposed = true;
			invalidate();
			rtm.removeEventListener("lock", onLock);
		},
	};
}
