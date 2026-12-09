const configuredEdition = require("./edition.json").edition;

const profiles = Object.freeze({
	cn: Object.freeze({
		edition: "cn",
		productName: "声网实时转录翻译",
	}),
	global: Object.freeze({
		edition: "global",
		productName: "Agora Realtime Transcription",
	}),
});

const resolveDesktopBranding = (edition = configuredEdition) => {
	const profile = profiles[edition];
	if (!profile) {
		throw new Error(`Unsupported desktop edition: ${String(edition)}`);
	}
	return profile;
};

module.exports = { resolveDesktopBranding };
