import type { CaptionStorageProvider } from "./env";

export const mapCaptionProviderToShengwangVendor = (
	provider: CaptionStorageProvider,
) => (provider === "aws" ? 1 : 2);

const sanitizeCaptionSegment = (value: string) =>
	value.replace(/[^A-Za-z0-9]/g, "").slice(0, 48);

const requireCaptionSegment = (value: string, fallback: string) =>
	sanitizeCaptionSegment(value) || fallback;

export const buildCaptionPrefixSegments = ({
	prefixRoot,
	channelName,
	sessionId,
}: {
	prefixRoot: string;
	channelName: string;
	sessionId: string;
}) => [
	...prefixRoot
		.split("/")
		.map((segment) => sanitizeCaptionSegment(segment))
		.filter(Boolean),
	requireCaptionSegment(channelName, "channel"),
	requireCaptionSegment(sessionId, "session"),
];

export const buildCaptionFileNamePrefixList = ({
	prefixRoot,
	channelName,
	sessionId,
}: {
	prefixRoot: string;
	channelName: string;
	sessionId: string;
}) => buildCaptionPrefixSegments({ prefixRoot, channelName, sessionId });
