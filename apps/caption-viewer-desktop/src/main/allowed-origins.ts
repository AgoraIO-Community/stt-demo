export const BUILT_IN_ALLOWED_ORIGINS = [
	"http://localhost:3000",
	"http://127.0.0.1:3000",
	"http://localhost:5173",
	"http://127.0.0.1:5173",
	"https://stt-demo-cn-staging.sh3.agoralab.co",
	"https://stt-demo-cn-preprod.sh3.agoralab.co",
	"https://stt-demo-cn-pre.shengwang.cn",
	"https://stt-demo-cn.sh3.agoralab.co",
	"https://stt-demo-cn.bj2.agoralab.co",
	"https://stt-demo-cn.shengwang.cn",
	"https://stt-demo-global-staging.da3.agoralab.co",
	"https://stt-demo-global-preprod.da3.agoralab.co",
	"https://stt-demo-global-pre.agora.io",
	"https://stt-demo-global.da3.agoralab.co",
	"https://stt-demo-global.dc3.agoralab.co",
	"https://stt-demo-global.agora.io",
] as const;

export const resolveAllowedOrigins = (configuredOrigins?: string) => {
	const origins = new Set<string>(BUILT_IN_ALLOWED_ORIGINS);

	for (const origin of configuredOrigins?.split(",") ?? []) {
		const trimmedOrigin = origin.trim();
		if (trimmedOrigin) {
			origins.add(trimmedOrigin);
		}
	}

	return [...origins];
};
