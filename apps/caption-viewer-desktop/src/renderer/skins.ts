export type CaptionViewerSkinId = "default" | "rte2026";

export type CaptionViewerSkin = {
	id: CaptionViewerSkinId;
	label: string;
	windowClassName: string;
	brandLabel?: string;
};

export const CAPTION_VIEWER_SKINS: CaptionViewerSkin[] = [
	{
		id: "default",
		label: "默认",
		windowClassName: "skin-default",
	},
	{
		id: "rte2026",
		label: "RTE 2026",
		windowClassName: "skin-rte2026",
		brandLabel: "RTE 2026",
	},
];

export const getCaptionViewerSkin = (skinId: CaptionViewerSkinId) =>
	CAPTION_VIEWER_SKINS.find((skin) => skin.id === skinId) ??
	CAPTION_VIEWER_SKINS[0];
