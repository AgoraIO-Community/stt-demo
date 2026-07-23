export const SUBTITLE_CAPTURE_CAPACITY = 10_000;

export type SubtitleCaptureEntry = {
	seq: number;
	at: string;
	label: string;
	payload: unknown;
};

export type SubtitleCaptureExport = {
	version: 1;
	exportedAt: string;
	capacity: number;
	recorded: number;
	dropped: number;
	timeline: SubtitleCaptureEntry[];
};

let nextSeq = 1;
let dropped = 0;
const timeline: SubtitleCaptureEntry[] = [];

export const recordSubtitleCapture = (label: string, payload: unknown) => {
	const entry: SubtitleCaptureEntry = {
		seq: nextSeq,
		at: new Date().toISOString(),
		label,
		payload,
	};
	nextSeq += 1;

	if (timeline.length >= SUBTITLE_CAPTURE_CAPACITY) {
		timeline.shift();
		dropped += 1;
	}

	timeline.push(entry);
	return entry;
};

export const clearSubtitleCapture = () => {
	nextSeq = 1;
	dropped = 0;
	timeline.length = 0;
};

export const exportSubtitleCapture = (): SubtitleCaptureExport => ({
	version: 1,
	exportedAt: new Date().toISOString(),
	capacity: SUBTITLE_CAPTURE_CAPACITY,
	recorded: timeline.length,
	dropped,
	timeline: [...timeline],
});
