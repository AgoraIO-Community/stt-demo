import { useEffect } from "react";
import type { SttRoomMetadata } from "../domain";
import { DEFAULT_EXPERIENCE_SECONDS } from "../room-settings";
import type { GroupRtmSession } from "./rtm-client";

export function useRoomExperienceLimit({
	active,
	metadata,
	session,
	onExpire,
}: {
	active: boolean;
	metadata: SttRoomMetadata;
	session: GroupRtmSession | null;
	onExpire: (
		session: GroupRtmSession,
		metadata: SttRoomMetadata,
		reason: "expired",
	) => Promise<void>;
}) {
	useEffect(() => {
		if (
			!active ||
			!session ||
			metadata.status !== "start" ||
			!metadata.startedAt
		)
			return;
		const remaining =
			metadata.startedAt + DEFAULT_EXPERIENCE_SECONDS * 1000 - Date.now();
		const timer = setTimeout(
			() => void onExpire(session, metadata, "expired"),
			Math.max(0, remaining),
		);
		return () => clearTimeout(timer);
	}, [active, metadata, session, onExpire]);
}
