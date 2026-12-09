import AgoraRTM from "agora-rtm";
import {
	AGORA_RTM_ADMISSION_LOCK_NAME,
	AGORA_RTM_ADMISSION_METADATA_KEY,
	AGORA_RTM_CHANNEL_TYPE,
	AGORA_RTM_ROOM_METADATA_KEY,
	AGORA_RTM_STT_LOCK_NAME,
	AGORA_RTM_VIEWER_LINK_KEY,
	emptyRoomAdmissionMetadata,
	emptyRoomMetadata,
	parseRoomAdmissionMetadata,
	parseRoomMetadata,
	type SttRoomAdmissionMetadata,
	type SttRoomMember,
	type SttRoomMetadata,
	stringifyRoomAdmissionMetadata,
	stringifyRoomMetadata,
} from "../domain";
import {
	getParticipantLimitReachedMessage,
	isParticipantLimitReached,
} from "../room-settings";
import { trackLockReleases } from "./rtm-lock-release";
import {
	createPresenceReadyChannelName,
	type RtmPresenceEvent,
	runPresenceOperationWithRetry,
	waitForPresenceSnapshot,
} from "./rtm-presence-ready";

const { RTM } = AgoraRTM;
const RTM_CONFIG = {
	useStringUserId: true,
	logLevel: "debug",
	logUpload: true,
	presenceTimeout: 15,
} as const;

type RoomMetadataSnapshot = {
	majorRevision?: number;
	metadata?: Record<string, { value: string }>;
};

type RtmStorageEvent = {
	channelName?: string;
	storageType?: string;
	data?: RoomMetadataSnapshot;
};

type GroupRtmOptions = {
	appId: string;
	userId: string;
	rtcUid: string;
	token: string | null;
	channelName: string;
	displayName: string;
	onMembers: (members: SttRoomMember[]) => void;
	onMetadata: (metadata: SttRoomMetadata) => void;
	prepareRoom?: (
		session: Pick<GroupRtmSession, "getMetadata" | "setMetadata">,
	) => Promise<SttRoomMetadata>;
	// undefined means the local RTC connection cannot provide an online snapshot.
	getRtcUserIds?: () => string[] | undefined;
	onAdmissionRejected?: (error: Error) => void;
	onLockReleaseFailed?: (error: Error) => void;
};

type MobileViewerRtmOptions = {
	appId: string;
	userId: string;
	token: string | null;
	channelName: string;
	onMembers: (members: SttRoomMember[]) => void;
	onEnded?: () => void;
	onMetadata?: (metadata: SttRoomMetadata) => void;
};

export type GroupRtmSession = {
	getMetadata: () => Promise<SttRoomMetadata>;
	publishViewerLink?: (value: {
		viewerToken: string;
		channelName: string;
		agentId: string;
	}) => Promise<void>;
	setMetadata: (metadata: SttRoomMetadata) => Promise<void>;
	withSttLock: <T>(operation: () => Promise<T>) => Promise<T>;
	reconcileAdmission: () => Promise<void>;
	ensureAdmission: () => Promise<void>;
	leave: () => Promise<void>;
};

export type MobileViewerRtmSession = {
	leave: () => Promise<void>;
	renewToken?: (token: string) => Promise<void>;
	getMetadata?: () => Promise<SttRoomMetadata>;
};

const stateToMember = (
	userId: string,
	states: Record<string, string> | undefined,
	previous?: SttRoomMember,
	fillOnly = false,
): SttRoomMember => ({
	userId,
	rtcUid:
		(fillOnly ? previous?.rtcUid : undefined) ||
		states?.rtcUid ||
		previous?.rtcUid,
	displayName:
		(fillOnly ? previous?.displayName : undefined) ||
		states?.displayName ||
		previous?.displayName ||
		userId,
	joinedAt:
		(fillOnly ? previous?.joinedAt : undefined) ??
		(states?.joinedAt ? Number(states.joinedAt) : previous?.joinedAt),
});

const readOnlineMembers = async (
	rtm: InstanceType<typeof RTM>,
	channelName: string,
) => {
	const users: Array<{ userId: string; states?: Record<string, string> }> = [];
	let page: string | undefined;
	do {
		const response = await runPresenceOperationWithRetry(() =>
			rtm.presence.getOnlineUsers(channelName, AGORA_RTM_CHANNEL_TYPE, {
				includedUserId: true,
				includedState: true,
				...(page ? { page } : {}),
			}),
		);
		if (!Array.isArray(response.occupants))
			throw new Error("Invalid RTM online users response");
		users.push(...response.occupants);
		page = response.nextPage;
	} while (page);
	return users;
};

const lockExists = (
	lockName: string,
	lockDetails: Array<{ lockName?: string }> = [],
) => lockDetails.some((lock) => lock.lockName === lockName);

const normalizePresenceUserStates = (
	value:
		| Array<{ userId?: string; states?: Record<string, string> }>
		| { users?: string[] }
		| undefined,
) => {
	if (Array.isArray(value)) {
		return value;
	}
	return value?.users?.map((userId) => ({ userId })) ?? [];
};

const createMetadataItem = ({
	key,
	value,
	revision = -1,
}: {
	key: string;
	value: string;
	revision?: number;
}) => ({
	key,
	value,
	revision,
	getKey() {
		return key;
	},
	getValue() {
		return value;
	},
	getRevision() {
		return revision;
	},
});

const hasMetadataKey = (
	response: { metadata?: Record<string, unknown> } | undefined,
	key: string,
) => Boolean(response?.metadata?.[key]);

// Each connection accepts its first snapshot, then only moves forward in revision.
// Reads and pushes share this state so a late initialization read cannot roll back UI.
const createRoomMetadataSnapshotReader = () => {
	let latest:
		| { revision: number | undefined; metadata: SttRoomMetadata }
		| undefined;
	return (snapshot?: RoomMetadataSnapshot) => {
		if (!snapshot) return latest?.metadata ?? emptyRoomMetadata();
		const revision = snapshot.majorRevision;
		const versioned =
			typeof revision === "number" &&
			Number.isSafeInteger(revision) &&
			revision >= 0;
		if (
			latest?.revision !== undefined &&
			(!versioned || revision < latest.revision)
		)
			return latest.metadata;
		const metadata = parseRoomMetadata(
			snapshot.metadata?.[AGORA_RTM_ROOM_METADATA_KEY]?.value,
		);
		latest = { revision: versioned ? revision : undefined, metadata };
		return metadata;
	};
};

export const joinGroupRtmSession = async ({
	appId,
	userId,
	rtcUid,
	token,
	channelName,
	displayName,
	onMembers,
	onMetadata,
	prepareRoom,
	getRtcUserIds,
	onAdmissionRejected,
	onLockReleaseFailed,
}: GroupRtmOptions): Promise<GroupRtmSession> => {
	const rtm = new RTM(appId, userId, RTM_CONFIG);
	const members = new Map<string, SttRoomMember>();
	const readRoomMetadataSnapshot = createRoomMetadataSnapshotReader();
	let localPresencePublished = false;
	let left = false;
	let ready = false;
	let connectionLost = false;
	let slotClaimed = false;
	let leavePromise: Promise<void> | undefined;
	let lastRoomMetadataValue: string | undefined;
	const releases = trackLockReleases(
		rtm,
		channelName,
		userId,
		(error, lockName) => {
			logLockFailure("releaseLock", lockName, error);
			if (!left) onLockReleaseFailed?.(error);
		},
	);
	const emitMetadata = (metadata: SttRoomMetadata) => {
		if (left) return;
		const value = stringifyRoomMetadata(metadata);
		if (value === lastRoomMetadataValue) return;
		lastRoomMetadataValue = value;
		onMetadata(metadata);
	};
	const localMemberState = {
		displayName,
		rtcUid,
		joinedAt: String(Date.now()),
	};
	const localMember = () => stateToMember(userId, localMemberState);

	const emitMembers = () => {
		if (!left) onMembers([...members.values()]);
	};
	const upsertLocalMember = () => {
		if (!localPresencePublished) {
			return;
		}
		members.set(userId, localMember());
	};

	const upsertMembers = (
		users: Array<{ userId?: string; states?: Record<string, string> }> = [],
		fillOnly = false,
	) => {
		for (const user of users) {
			if (
				!user.userId ||
				(!user.states?.displayName && !members.get(user.userId)?.displayName)
			) {
				// A bare Presence JOIN is not a published participant identity.
				continue;
			}
			members.set(
				user.userId,
				user.userId === userId && localPresencePublished
					? localMember()
					: stateToMember(
							user.userId,
							user.states,
							members.get(user.userId),
							fillOnly,
						),
			);
		}
		emitMembers();
	};

	const replaceMembers = (
		users: Array<{ userId?: string; states?: Record<string, string> }> = [],
	) => {
		const next = users.flatMap((user) => {
			if (
				!user.userId ||
				(!user.states?.displayName && !members.get(user.userId)?.displayName)
			)
				return [];
			return [
				stateToMember(user.userId, user.states, members.get(user.userId)),
			];
		});
		members.clear();
		for (const member of next) members.set(member.userId, member);
		upsertLocalMember();
		emitMembers();
	};

	const removeMembers = (users: Array<{ userId?: string }> = []) => {
		for (const user of users) {
			if (user.userId) {
				members.delete(user.userId);
			}
		}
		emitMembers();
	};

	rtm.addEventListener("presence", (event: RtmPresenceEvent) => {
		if (left || event.channelName !== channelName) {
			return;
		}

		switch (event.eventType) {
			case "SNAPSHOT":
				replaceMembers(event.snapshot ?? []);
				break;
			case "REMOTE_STATE_CHANGED":
				if (event.publisher) {
					upsertMembers([
						{ userId: event.publisher, states: event.stateChanged ?? {} },
					]);
				}
				break;
			case "REMOTE_JOIN":
				if (event.publisher) {
					upsertMembers([{ userId: event.publisher }]);
				}
				break;
			case "REMOTE_LEAVE":
			case "REMOTE_TIMEOUT":
				if (event.publisher) {
					removeMembers([{ userId: event.publisher }]);
				}
				break;
			default:
				if (event.snapshot) {
					replaceMembers(event.snapshot);
				}
				break;
		}

		if (event.interval) {
			upsertMembers(normalizePresenceUserStates(event.interval.join));
			upsertMembers(event.interval.userStateList ?? []);
			removeMembers(normalizePresenceUserStates(event.interval.leave));
			removeMembers(normalizePresenceUserStates(event.interval.timeout));
		}
		if (
			ready &&
			!connectionLost &&
			readRoomMetadataSnapshot().controllerUserId === userId &&
			(event.eventType === "REMOTE_LEAVE" ||
				event.eventType === "REMOTE_TIMEOUT" ||
				event.eventType === "SNAPSHOT" ||
				event.interval)
		) {
			void reconcileAdmission().catch((error) =>
				console.warn("RTM admission reconciliation failed", error),
			);
		}
	});

	rtm.addEventListener("storage", (event: RtmStorageEvent) => {
		if (left || event.channelName !== channelName) {
			return;
		}
		const value = event.data?.metadata?.[AGORA_RTM_ROOM_METADATA_KEY]?.value;
		if (value !== undefined)
			emitMetadata(readRoomMetadataSnapshot(event.data ?? {}));
		const admission =
			event.data?.metadata?.[AGORA_RTM_ADMISSION_METADATA_KEY]?.value;
		if (
			ready &&
			!connectionLost &&
			admission !== undefined &&
			!parseRoomAdmissionMetadata(admission).participantUserIds.includes(userId)
		) {
			void reconcileAdmission(false, true).catch((error) =>
				console.warn("RTM local admission check failed", error),
			);
		}
	});

	rtm.addEventListener("linkState", (event) => {
		if (left || event.serviceType !== "MESSAGE") return;
		if (
			event.affectedChannels.length > 0 &&
			!event.affectedChannels.includes(channelName)
		)
			return;
		if (
			event.currentState === "CONNECTED" &&
			!event.unrestoredChannels?.includes(channelName)
		) {
			const recovered = connectionLost;
			connectionLost = false;
			if (ready && recovered) {
				// Read the state missed while offline; an ended room still follows the existing end handler.
				void reconcileAdmission(true).catch((error) =>
					console.warn("RTM room state refresh failed", error),
				);
			}
		} else if (
			event.previousState === "CONNECTED" ||
			event.unrestoredChannels?.includes(channelName)
		) {
			// Block room writes while disconnected, but let the SDK reconnect the same session.
			connectionLost = true;
			releases.invalidate();
		}
	});

	const failInitialization = async (error: unknown): Promise<never> => {
		left = true;
		releases.dispose();
		if (slotClaimed) await releaseAdmissionSlot().catch(() => undefined);
		await rtm.unsubscribe(channelName).catch(() => undefined);
		await rtm
			.unsubscribe(createPresenceReadyChannelName(userId))
			.catch(() => undefined);
		await rtm.logout().catch(() => undefined);
		throw error;
	};
	await rtm.login(token ? { token } : {}).catch(failInitialization);
	const presenceReadyChannelName = createPresenceReadyChannelName(userId);
	const presenceReady = waitForPresenceSnapshot(rtm, presenceReadyChannelName);
	await rtm
		.subscribe(presenceReadyChannelName, {
			withMessage: false,
			withPresence: true,
			beQuiet: true,
		})
		.catch(failInitialization);
	await presenceReady.catch(failInitialization);
	await rtm.unsubscribe(presenceReadyChannelName).catch(() => undefined);

	const existingMetadata = await rtm.storage
		.getChannelMetadata(channelName, AGORA_RTM_CHANNEL_TYPE)
		.catch(failInitialization);
	const missingInitialMetadataItems = [
		!hasMetadataKey(existingMetadata, AGORA_RTM_ROOM_METADATA_KEY)
			? createMetadataItem({
					key: AGORA_RTM_ROOM_METADATA_KEY,
					value: stringifyRoomMetadata(emptyRoomMetadata()),
					revision: 0,
				})
			: null,
		!hasMetadataKey(existingMetadata, AGORA_RTM_ADMISSION_METADATA_KEY)
			? createMetadataItem({
					key: AGORA_RTM_ADMISSION_METADATA_KEY,
					value: stringifyRoomAdmissionMetadata(emptyRoomAdmissionMetadata()),
					revision: 0,
				})
			: null,
	].filter((item): item is ReturnType<typeof createMetadataItem> =>
		Boolean(item),
	);
	if (missingInitialMetadataItems.length > 0) {
		await rtm.storage
			.setChannelMetadata(
				channelName,
				AGORA_RTM_CHANNEL_TYPE,
				missingInitialMetadataItems,
				{ majorRevision: -1 },
			)
			.catch(() => undefined);
	}

	const businessPresenceReady = waitForPresenceSnapshot(rtm, channelName);
	await rtm
		.subscribe(channelName, {
			withMessage: false,
			withPresence: true,
			withMetadata: true,
			withLock: true,
		})
		.catch(failInitialization);
	await businessPresenceReady.catch(failInitialization);

	const getMetadata = async () => {
		const response = await rtm.storage.getChannelMetadata(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
		);
		return readRoomMetadataSnapshot(response);
	};

	const getAdmissionMetadata = async () => {
		const response = await rtm.storage.getChannelMetadata(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
		);
		return parseRoomAdmissionMetadata(
			response.metadata[AGORA_RTM_ADMISSION_METADATA_KEY]?.value,
		);
	};

	const ensureLock = async (lockName: string) => {
		const response = await rtm.lock.getLock(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
		);
		if (lockExists(lockName, response.lockDetails)) {
			return;
		}
		await rtm.lock.setLock(channelName, AGORA_RTM_CHANNEL_TYPE, lockName, {
			ttl: 10,
		});
	};

	const setMetadata = async (
		metadata: SttRoomMetadata,
		lockName = AGORA_RTM_STT_LOCK_NAME,
	) => {
		const ending = metadata.status === "end";
		if (!ending) await releases.wait(lockName);
		if (left || connectionLost)
			throw new Error("RTM session is unavailable for room writes");
		// Publishing a stopped session must not depend on either control lock.
		const options = ending
			? { majorRevision: -1 }
			: { majorRevision: -1, lockName };
		await rtm.storage.setChannelMetadata(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
			[
				createMetadataItem({
					key: AGORA_RTM_ROOM_METADATA_KEY,
					value: stringifyRoomMetadata(metadata),
					revision: -1,
				}),
				...(ending
					? [
							createMetadataItem({
								key: AGORA_RTM_ADMISSION_METADATA_KEY,
								value: stringifyRoomAdmissionMetadata(
									emptyRoomAdmissionMetadata(),
								),
								revision: -1,
							}),
						]
					: []),
			],
			options,
		);
		try {
			if (metadata.status === "end") {
				const response = await rtm.storage.getChannelMetadata(
					channelName,
					AGORA_RTM_CHANNEL_TYPE,
				);
				if (response.metadata[AGORA_RTM_VIEWER_LINK_KEY]) {
					await rtm.storage.removeChannelMetadata(
						channelName,
						AGORA_RTM_CHANNEL_TYPE,
						{
							data: [
								createMetadataItem({
									key: AGORA_RTM_VIEWER_LINK_KEY,
									value: "",
								}),
							],
							majorRevision: -1,
						},
					);
				}
			}
		} finally {
			emitMetadata(metadata);
		}
	};

	const setAdmissionMetadata = async (metadata: SttRoomAdmissionMetadata) => {
		await releases.wait(AGORA_RTM_ADMISSION_LOCK_NAME);
		if (connectionLost)
			throw new Error("RTM connection lost during admission update");
		await rtm.storage.setChannelMetadata(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
			[
				createMetadataItem({
					key: AGORA_RTM_ADMISSION_METADATA_KEY,
					value: stringifyRoomAdmissionMetadata(metadata),
					revision: -1,
				}),
			],
			{ majorRevision: -1, lockName: AGORA_RTM_ADMISSION_LOCK_NAME },
		);
	};

	const ensureSttLock = async () => {
		await ensureLock(AGORA_RTM_STT_LOCK_NAME);
	};

	const logLockFailure = (
		operation: string,
		lockName: string,
		error: unknown,
		waitedMs?: number,
	) => {
		console.warn("RTM lock operation failed", {
			operation,
			channelName,
			userId,
			lockName,
			waitedMs,
			code:
				typeof error === "object" && error !== null && "code" in error
					? error.code
					: undefined,
			message: error instanceof Error ? error.message : String(error),
		});
	};
	const releaseLock = releases.release;
	const acquireLockWithRetry = async (
		lockName: string,
		allowLeaving = false,
	) => {
		const startedAt = Date.now();
		const deadline = startedAt + 15000;
		const timeoutError = () =>
			Object.assign(new Error("Room is busy. Please try again."), {
				name: "RtmLockTimeoutError",
			});
		const assertConnected = () => {
			if (connectionLost && !allowLeaving)
				throw new Error("RTM connection lost while waiting for room lock");
			if (left && !allowLeaving)
				throw new Error("RTM session has left the room");
		};
		let retried = false;
		try {
			await releases.wait(lockName);
			for (;;) {
				assertConnected();
				if (Date.now() >= deadline) throw timeoutError();
				try {
					await rtm.lock.acquireLock(
						channelName,
						AGORA_RTM_CHANNEL_TYPE,
						lockName,
						{ retry: false },
					);
				} catch (error) {
					if (
						typeof error !== "object" ||
						error === null ||
						!("code" in error) ||
						error.code !== -14007
					)
						throw error;
					// Cleanup can make one best-effort release, but must not wait on a lost connection.
					if (connectionLost && allowLeaving) throw error;
					assertConnected();
					const remaining = deadline - Date.now();
					if (remaining <= 0) throw timeoutError();
					retried = true;
					await new Promise((resolve) =>
						setTimeout(
							resolve,
							Math.min(remaining, 200 + Math.floor(Math.random() * 301)),
						),
					);
					continue;
				}
				// The SDK request may complete after disconnect/leave; never abandon an acquired lock.
				try {
					assertConnected();
					if (Date.now() >= deadline) throw timeoutError();
				} catch (error) {
					await releaseLock(lockName);
					throw error;
				}
				if (retried)
					console.info("RTM lock contention resolved", {
						channelName,
						userId,
						lockName,
						waitedMs: Date.now() - startedAt,
					});
				return;
			}
		} catch (error) {
			logLockFailure("acquireLock", lockName, error, Date.now() - startedAt);
			throw error;
		}
	};

	let sttOperation: Promise<unknown> = Promise.resolve();
	const withSttLock: GroupRtmSession["withSttLock"] = (operation) => {
		const next = sttOperation
			.catch(() => undefined)
			.then(async () => {
				await releases.wait(AGORA_RTM_STT_LOCK_NAME);
				await ensureSttLock();
				await acquireLockWithRetry(AGORA_RTM_STT_LOCK_NAME);
				try {
					return await operation();
				} finally {
					await releaseLock(AGORA_RTM_STT_LOCK_NAME);
				}
			});
		sttOperation = next;
		return next;
	};

	let admissionOperation: Promise<unknown> = Promise.resolve();
	const withAdmissionLock = <T>(
		operation: () => Promise<T>,
		allowLeaving = false,
	) => {
		const next = admissionOperation
			.catch(() => undefined)
			.then(async () => {
				await releases.wait(AGORA_RTM_ADMISSION_LOCK_NAME);
				await ensureLock(AGORA_RTM_ADMISSION_LOCK_NAME);
				await acquireLockWithRetry(AGORA_RTM_ADMISSION_LOCK_NAME, allowLeaving);
				try {
					return await operation();
				} finally {
					await releaseLock(AGORA_RTM_ADMISSION_LOCK_NAME);
				}
			});
		admissionOperation = next;
		return next;
	};

	const releaseAdmissionSlot = () =>
		withAdmissionLock(async () => {
			const currentParticipantUserIds = (await getAdmissionMetadata())
				.participantUserIds;
			const nextParticipantUserIds = currentParticipantUserIds.filter(
				(id) => id !== userId,
			);
			if (currentParticipantUserIds.length !== nextParticipantUserIds.length) {
				await setAdmissionMetadata({
					participantUserIds: nextParticipantUserIds,
				});
			}
		}, true);

	let admissionReconciliation: Promise<void> | undefined;
	const reconcileAdmission = (
		restorePresence = false,
		selfOnly = false,
	): Promise<void> => {
		if (left || !ready || connectionLost) return Promise.resolve();
		if (admissionReconciliation)
			return restorePresence
				? admissionReconciliation.then(() => reconcileAdmission(true))
				: admissionReconciliation;
		let rejection: Error | undefined;
		admissionReconciliation = (async () => {
			const snapshot = await getMetadata();
			emitMetadata(snapshot);
			if (
				left ||
				connectionLost ||
				snapshot.status === "end" ||
				snapshot.status === "stopping"
			)
				return;
			const reclaimPeers = !selfOnly && snapshot.controllerUserId === userId;
			// The usual post-join check reads only; it does not reacquire STT control.
			if (
				!restorePresence &&
				!reclaimPeers &&
				(await getAdmissionMetadata()).participantUserIds.includes(userId)
			)
				return;
			await withSttLock(async () => {
				const room = await getMetadata();
				emitMetadata(room);
				// An ended session must never regain a reservation on reconnect.
				if (room.status === "end" || room.status === "stopping") return;
				await withAdmissionLock(async () => {
					const admission = await getAdmissionMetadata();
					const canReclaim =
						reclaimPeers &&
						room.controllerUserId === userId &&
						getRtcUserIds?.() !== undefined;
					const onlineUsers = canReclaim
						? await readOnlineMembers(rtm, channelName)
						: [];
					if (left || connectionLost) return;
					const rtcIds = canReclaim ? getRtcUserIds?.() : undefined;
					const onlineIds = new Set(onlineUsers.map((user) => user.userId));
					// Web participant RTM IDs and RTC UIDs share the same numeric identity.
					const next = admission.participantUserIds.filter(
						(id) =>
							id === userId ||
							rtcIds === undefined ||
							onlineIds.has(id) ||
							rtcIds.includes(id),
					);
					if (!next.includes(userId)) {
						if (isParticipantLimitReached(next.length)) {
							rejection = new Error(getParticipantLimitReachedMessage());
							throw rejection;
						}
						next.push(userId);
					}
					if (
						JSON.stringify(next) !==
						JSON.stringify(admission.participantUserIds)
					)
						await setAdmissionMetadata({ participantUserIds: next });
					if (restorePresence && !left && !connectionLost) {
						// Presence state can be cleared by a timeout even though RTC stayed online.
						await runPresenceOperationWithRetry(() =>
							rtm.presence.setState(
								channelName,
								AGORA_RTM_CHANNEL_TYPE,
								localMemberState,
							),
						);
						upsertLocalMember();
						emitMembers();
					}
				});
			});
		})()
			.catch((error) => {
				// Local leave also takes the admission lock, so notify only after releasing it.
				if (rejection && error === rejection) onAdmissionRejected?.(rejection);
				throw error;
			})
			.finally(() => {
				admissionReconciliation = undefined;
			});
		return admissionReconciliation;
	};

	await withSttLock(async () => {
		const room = prepareRoom
			? await prepareRoom({ getMetadata, setMetadata })
			: await getMetadata();
		if (room.status === "stopping") throw new Error("Room is closing");
		await withAdmissionLock(async () => {
			const admission = await getAdmissionMetadata();
			const onlineUsers = await readOnlineMembers(rtm, channelName);
			const onlineIds = new Set(onlineUsers.map((user) => user.userId));
			const currentParticipantUserIds =
				room.status === "end"
					? admission.participantUserIds.filter((id) => onlineIds.has(id))
					: admission.participantUserIds;
			const nextParticipantUserIds = currentParticipantUserIds.includes(userId)
				? currentParticipantUserIds
				: [...currentParticipantUserIds, userId];
			if (
				!currentParticipantUserIds.includes(userId) &&
				isParticipantLimitReached(currentParticipantUserIds.length)
			) {
				throw new Error(getParticipantLimitReachedMessage());
			}
			slotClaimed = true;
			await setAdmissionMetadata({
				participantUserIds: nextParticipantUserIds,
			});
			try {
				await runPresenceOperationWithRetry(() =>
					rtm.presence.setState(channelName, AGORA_RTM_CHANNEL_TYPE, {
						...localMemberState,
					}),
				);
				localPresencePublished = true;
				upsertLocalMember();
				emitMembers();
				upsertMembers(onlineUsers, true);
			} catch (error) {
				await setAdmissionMetadata({
					participantUserIds: currentParticipantUserIds,
				});
				slotClaimed = false;
				throw error;
			}
		});
	}).catch(failInitialization);
	await getMetadata().catch(failInitialization);
	if (connectionLost)
		return failInitialization(
			new Error("RTM connection lost during room join"),
		);
	ready = true;
	emitMetadata(readRoomMetadataSnapshot());

	return {
		getMetadata,
		publishViewerLink: async (value) => {
			await releases.wait(AGORA_RTM_STT_LOCK_NAME);
			if (left || connectionLost)
				throw new Error("RTM session is unavailable for room writes");
			await rtm.storage.setChannelMetadata(
				channelName,
				AGORA_RTM_CHANNEL_TYPE,
				[
					createMetadataItem({
						key: AGORA_RTM_VIEWER_LINK_KEY,
						value: JSON.stringify(value),
					}),
				],
			);
		},
		setMetadata,
		withSttLock,
		reconcileAdmission,
		ensureAdmission: () => reconcileAdmission(false, true),
		leave: () => {
			if (leavePromise) return leavePromise;
			left = true;
			releases.dispose();
			leavePromise = (async () => {
				const failures: unknown[] = [];
				const attempt = async (operation: () => Promise<unknown>) => {
					try {
						await operation();
					} catch (error) {
						failures.push(error);
					}
				};
				if (slotClaimed) await attempt(releaseAdmissionSlot);
				localPresencePublished = false;
				members.delete(userId);
				await attempt(() =>
					rtm.presence.removeState(channelName, AGORA_RTM_CHANNEL_TYPE),
				);
				await attempt(() => rtm.unsubscribe(channelName));
				await attempt(() => rtm.logout());
				if (failures.length)
					throw new AggregateError(failures, "RTM cleanup incomplete");
			})();
			return leavePromise;
		},
	};
};

export const joinMobileViewerRtmSession = async ({
	appId,
	userId,
	token,
	channelName,
	onMembers,
	onEnded,
	onMetadata,
}: MobileViewerRtmOptions): Promise<MobileViewerRtmSession> => {
	const rtm = new RTM(appId, userId, RTM_CONFIG);
	const members = new Map<string, SttRoomMember>();

	let left = false;
	const emitMembers = () => {
		if (!left) onMembers([...members.values()]);
	};
	const upsertMembers = (
		users: Array<{ userId?: string; states?: Record<string, string> }> = [],
		fillOnly = false,
	) => {
		for (const user of users) {
			if (
				!user.userId ||
				(!user.states?.displayName && !members.get(user.userId)?.displayName)
			) {
				// A bare Presence JOIN is not a published participant identity.
				continue;
			}
			members.set(
				user.userId,
				stateToMember(
					user.userId,
					user.states,
					members.get(user.userId),
					fillOnly,
				),
			);
		}
		emitMembers();
	};

	const replaceMembers = (
		users: Array<{ userId?: string; states?: Record<string, string> }> = [],
	) => {
		const next = users.flatMap((user) => {
			if (
				!user.userId ||
				(!user.states?.displayName && !members.get(user.userId)?.displayName)
			)
				return [];
			return [
				stateToMember(user.userId, user.states, members.get(user.userId)),
			];
		});
		members.clear();
		for (const member of next) members.set(member.userId, member);
		emitMembers();
	};
	const removeMembers = (users: Array<{ userId?: string }> = []) => {
		for (const user of users) {
			if (user.userId) {
				members.delete(user.userId);
			}
		}
		emitMembers();
	};

	rtm.addEventListener("presence", (event: RtmPresenceEvent) => {
		if (left || event.channelName !== channelName) {
			return;
		}

		switch (event.eventType) {
			case "SNAPSHOT":
				replaceMembers(event.snapshot ?? []);
				break;
			case "REMOTE_STATE_CHANGED":
				if (event.publisher) {
					upsertMembers([
						{ userId: event.publisher, states: event.stateChanged ?? {} },
					]);
				}
				break;
			case "REMOTE_JOIN":
				if (event.publisher) {
					upsertMembers([{ userId: event.publisher }]);
				}
				break;
			case "REMOTE_LEAVE":
			case "REMOTE_TIMEOUT":
				if (event.publisher) {
					removeMembers([{ userId: event.publisher }]);
				}
				break;
			default:
				if (event.snapshot) {
					replaceMembers(event.snapshot);
				}
				break;
		}

		if (event.interval) {
			upsertMembers(normalizePresenceUserStates(event.interval.join));
			upsertMembers(event.interval.userStateList ?? []);
			removeMembers(normalizePresenceUserStates(event.interval.leave));
			removeMembers(normalizePresenceUserStates(event.interval.timeout));
		}
	});

	rtm.addEventListener("storage", (event: RtmStorageEvent) => {
		if (left || event.channelName !== channelName) return;
		const value = event.data?.metadata?.[AGORA_RTM_ROOM_METADATA_KEY]?.value;
		if (value) {
			const metadata = parseRoomMetadata(value);
			onMetadata?.(metadata);
			if (metadata.status === "end") onEnded?.();
		}
	});

	try {
		await rtm.login(token ? { token } : {});
		const presenceReadyChannelName = createPresenceReadyChannelName(userId);
		const presenceReady = waitForPresenceSnapshot(
			rtm,
			presenceReadyChannelName,
		);
		await rtm.subscribe(presenceReadyChannelName, {
			withMessage: false,
			withPresence: true,
			beQuiet: true,
		});
		await presenceReady;
		await rtm.unsubscribe(presenceReadyChannelName).catch(() => undefined);

		await rtm.subscribe(channelName, {
			withMetadata: true,
			withMessage: false,
			withPresence: true,
			beQuiet: true,
		});

		upsertMembers(await readOnlineMembers(rtm, channelName), true);
	} catch (error) {
		left = true;
		await rtm.unsubscribe(channelName).catch(() => undefined);
		await rtm
			.unsubscribe(createPresenceReadyChannelName(userId))
			.catch(() => undefined);
		await rtm.logout().catch(() => undefined);
		throw error;
	}

	return {
		renewToken: async (token: string) => {
			await rtm.renewToken(token);
		},
		getMetadata: async () => {
			const response = await rtm.storage.getChannelMetadata(
				channelName,
				AGORA_RTM_CHANNEL_TYPE,
			);
			return parseRoomMetadata(
				response.metadata[AGORA_RTM_ROOM_METADATA_KEY]?.value,
			);
		},
		leave: async () => {
			left = true;
			await rtm.unsubscribe(channelName).catch(() => undefined);
			await rtm.logout().catch(() => undefined);
		},
	};
};

// A quiet, metadata-only connection: never publish participant presence or join RTC.
export async function readMobileRoomViewerToken({
	appId,
	userId,
	token,
	channelName,
	agentIds,
}: import("../mobile-viewer").MobileRoomAccess) {
	const rtm = new RTM(appId, userId, RTM_CONFIG);
	try {
		await rtm.login(token ? { token } : {});
		await rtm.subscribe(channelName, {
			withMetadata: true,
			withMessage: false,
			withPresence: false,
			beQuiet: true,
		});
		const response = await rtm.storage.getChannelMetadata(
			channelName,
			AGORA_RTM_CHANNEL_TYPE,
		);
		const room = parseRoomMetadata(
			response.metadata[AGORA_RTM_ROOM_METADATA_KEY]?.value,
		);
		const raw = response.metadata[AGORA_RTM_VIEWER_LINK_KEY]?.value;
		const link = raw ? JSON.parse(raw) : null;
		if (
			room.status !== "start" ||
			!link ||
			link.channelName !== channelName ||
			link.agentId !== room.agentId ||
			!agentIds.includes(link.agentId) ||
			typeof link.viewerToken !== "string"
		)
			throw new Error("ROOM_UNAVAILABLE");
		return link.viewerToken as string;
	} finally {
		await rtm.unsubscribe(channelName).catch(() => undefined);
		await rtm.logout().catch(() => undefined);
	}
}

// The reader can outlive the page that created the task. No admission slot or
// participant Presence is published for a phone querying this persisted data.
export async function readMobileRoomViewerDescriptor(
	access: import("../mobile-viewer").MobileRoomAccess,
) {
	const rtm = new RTM(access.appId, access.userId, RTM_CONFIG);
	try {
		await rtm.login(access.token ? { token: access.token } : {});
		await rtm.subscribe(access.channelName, {
			withMetadata: true,
			withMessage: false,
			withPresence: false,
			beQuiet: true,
		});
		const response = await rtm.storage.getChannelMetadata(
			access.channelName,
			AGORA_RTM_CHANNEL_TYPE,
		);
		const room = parseRoomMetadata(
			response.metadata[AGORA_RTM_ROOM_METADATA_KEY]?.value,
		);
		if (
			room.status !== "start" ||
			!room.agentId ||
			!access.agentIds.includes(room.agentId) ||
			typeof room.viewerDescriptor !== "string"
		)
			throw new Error("ROOM_NOT_READY");
		return room.viewerDescriptor;
	} finally {
		await rtm.unsubscribe(access.channelName).catch(() => undefined);
		await rtm.logout().catch(() => undefined);
	}
}
