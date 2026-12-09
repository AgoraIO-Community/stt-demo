export type DesktopEdition = "cn" | "global";

export type DesktopBranding = {
	edition: DesktopEdition;
	productName: string;
};

export function resolveDesktopBranding(
	edition?: DesktopEdition | string,
): DesktopBranding;
