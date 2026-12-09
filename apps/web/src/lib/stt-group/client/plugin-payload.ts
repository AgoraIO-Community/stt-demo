import type { SttRoomMember, SubtitleLine } from "../domain";

export type PluginCaptionPayload = {
	type: "caption:upsert";
	protocolVersion: 1;
	channelName: string;
	lineId: string;
	speaker: {
		uid: string;
		nickname: string;
		color: string;
		avatarText: string;
	};
	timestampMs: number;
	sourceText?: string;
	sourceLanguage?: string;
	translations: Record<string, string>;
	isFinal: boolean;
	sourceFinal?: boolean;
	translationFinals?: Record<string, boolean>;
};

export type PluginCaptionUpdates = {
	upserts: PluginCaptionPayload[];
	removedLineIds: string[];
	nextCache: Map<string, string>;
};

const SPEAKER_COLORS = [
	"#2563eb",
	"#16a34a",
	"#dc2626",
	"#9333ea",
	"#ea580c",
	"#0891b2",
	"#c026d3",
	"#4f46e5",
] as const;

const hashSpeakerUid = (uid: string) => {
	let hash = 0;
	for (const char of uid) {
		hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
	}
	return hash;
};

const getSpeakerColor = (uid: string) =>
	SPEAKER_COLORS[hashSpeakerUid(uid) % SPEAKER_COLORS.length];

const getAvatarText = (value: string) => {
	const trimmed = value.trim();
	if (!trimmed) {
		return "U";
	}

	const [firstChar = "U"] = Array.from(trimmed);
	return /^[A-Za-z]$/.test(firstChar) ? firstChar.toUpperCase() : firstChar;
};

const resolveSpeakerMember = (line: SubtitleLine, members: SttRoomMember[]) =>
	members.find(
		(member) =>
			member.rtcUid === line.speakerUid || member.userId === line.speakerUid,
	);

export const toPluginCaptionPayload = ({
	channelName,
	line,
	members,
}: {
	channelName: string;
	line: SubtitleLine;
	members: SttRoomMember[];
}): PluginCaptionPayload => {
	const member = resolveSpeakerMember(line, members);
	const nickname = member?.displayName.trim() || line.speakerUid;
	const sourceText = line.sourceText.trim();

	return {
		type: "caption:upsert",
		protocolVersion: 1,
		channelName,
		lineId: line.id,
		speaker: {
			uid: line.speakerUid,
			nickname,
			color: getSpeakerColor(line.speakerUid),
			avatarText: getAvatarText(nickname),
		},
		timestampMs: line.startedAt ?? line.updatedAt,
		sourceLanguage: line.sourceLanguage,
		...(sourceText ? { sourceText } : {}),
		translations: { ...line.targetTexts },
		isFinal: line.isFinal,
		sourceFinal: line.sourceFragments?.length
			? line.sourceFragments.every((fragment) => fragment.isFinal)
			: line.isFinal,
		translationFinals: Object.fromEntries(
			Object.keys(line.targetTexts).map((language) => [
				language,
				line.targetTextFragments?.[language]?.length
					? line.targetTextFragments[language].every(
							(fragment) => fragment.isFinal,
						)
					: line.isFinal,
			]),
		),
	};
};

export type PluginCaptionInvalidation = {
	lineId: string;
	reason: "merged" | "revoked";
};

// An alias is invalid only when its business sentence is present as a replacement.
// A raw line falling out of the bounded source buffer supplies no such evidence.
export const getPluginCaptionInvalidations = (
	sourceLines: SubtitleLine[],
	projectedLines: SubtitleLine[],
): PluginCaptionInvalidation[] => {
	const projectedIds = new Set(projectedLines.map((line) => line.id));
	const invalidated = new Set<string>();
	for (const source of sourceLines) {
		if (
			!source.sentenceId ||
			!projectedIds.has(`sentence:${source.sentenceId}`)
		)
			continue;
		if (!projectedIds.has(source.id)) invalidated.add(source.id);
	}
	return [...invalidated].map((lineId) => ({ lineId, reason: "merged" }));
};

const INVALIDATED_CAPTION = "invalidated";

export const buildPluginCaptionUpdates = (
	payloads: PluginCaptionPayload[],
	previousCache: ReadonlyMap<string, string>,
	invalidations: readonly PluginCaptionInvalidation[] = [],
): PluginCaptionUpdates => {
	const nextCache = new Map<string, string>();
	const upserts: PluginCaptionPayload[] = [];

	for (const payload of payloads) {
		const previous = previousCache.get(payload.lineId);
		// Keep first-seen order even if a source without a start time is revised.
		const next =
			previous && previous !== INVALIDATED_CAPTION
				? {
						...payload,
						timestampMs: (JSON.parse(previous) as PluginCaptionPayload)
							.timestampMs,
					}
				: payload;
		const serialized = JSON.stringify(next);
		nextCache.set(next.lineId, serialized);
		if (previous !== serialized) upserts.push(next);
	}

	const removedLineIds: string[] = [];
	for (const { lineId } of invalidations) {
		if (nextCache.has(lineId)) continue;
		// Keep invalidation markers only while the corresponding source evidence exists.
		// They prevent repeated removes without retaining unbounded session history.
		if (previousCache.get(lineId) !== INVALIDATED_CAPTION)
			removedLineIds.push(lineId);
		nextCache.set(lineId, INVALIDATED_CAPTION);
	}
	return { upserts, removedLineIds, nextCache };
};
