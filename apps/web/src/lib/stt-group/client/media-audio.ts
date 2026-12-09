export class MediaAudioError extends Error {
	constructor(public readonly code: "unsupported" | "no-audio" | "ended") {
		super(code);
	}
}

export const stopMediaAudio = (stream: MediaStream | null) => {
	for (const track of stream?.getTracks() ?? []) track.stop();
};

// Must be called directly from a user gesture, before token/network requests.
export const captureMediaAudio = async (): Promise<MediaStream> => {
	if (!navigator.mediaDevices?.getDisplayMedia)
		throw new MediaAudioError("unsupported");
	const stream = await navigator.mediaDevices.getDisplayMedia({
		// Chrome can preselect this pane, but its native tab order is unchanged.
		video: { displaySurface: "monitor" },
		audio: true,
		// Browsers decide which surfaces support audio; this requests system audio.
		...{
			systemAudio: "include",
			monitorTypeSurfaces: "include",
			selfBrowserSurface: "exclude",
		},
	});
	if (!stream.getAudioTracks().some((track) => track.readyState === "live")) {
		stopMediaAudio(stream);
		throw new MediaAudioError("no-audio");
	}
	return stream;
};

export type MediaAudioMixer = {
	track: MediaStreamTrack;
	setMicrophone: (track: MediaStreamTrack | null) => void;
	close: () => Promise<void>;
};

export const createMediaAudioMixer = async (
	stream: MediaStream,
): Promise<MediaAudioMixer> => {
	const mediaTrack = stream
		.getAudioTracks()
		.find((track) => track.readyState === "live");
	if (!mediaTrack) throw new MediaAudioError("ended");
	const context = new AudioContext();
	let microphone: MediaStreamAudioSourceNode | null = null;
	let closed = false;
	try {
		const destination = context.createMediaStreamDestination();
		const media = context.createMediaStreamSource(
			new MediaStream([mediaTrack]),
		);
		media.connect(destination);
		await context.resume();
		return {
			track: destination.stream.getAudioTracks()[0],
			setMicrophone(track) {
				if (closed) return;
				microphone?.disconnect();
				microphone = track
					? context.createMediaStreamSource(new MediaStream([track]))
					: null;
				microphone?.connect(destination);
			},
			async close() {
				if (closed) return;
				closed = true;
				microphone?.disconnect();
				media.disconnect();
				stopMediaAudio(destination.stream);
				await context.close();
			},
		};
	} catch (error) {
		await context.close();
		throw error;
	}
};
