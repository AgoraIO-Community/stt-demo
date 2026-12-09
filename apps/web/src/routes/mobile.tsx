import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { MobileRoomEntry } from "#/components/stt-group/mobile-room-entry";
import { MobileViewer } from "#/components/stt-group/mobile-viewer";
import { useMobileViewer } from "./-use-mobile-viewer";

export const Route = createFileRoute("/mobile")({
	validateSearch: (search: Record<string, unknown>) => ({
		channelName:
			typeof search.channelName === "string" ? search.channelName.trim() : "",
		viewerToken:
			typeof search.viewerToken === "string" ? search.viewerToken : "",
	}),
	component: MobileRoute,
});

export function MobileRoute() {
	const { viewerToken, channelName } = Route.useSearch();
	const navigate = Route.useNavigate();
	const { state, session, lines, members, errorMessage } = useMobileViewer(
		channelName,
		viewerToken,
	);
	const [displayMode, setDisplayMode] = React.useState<
		"both" | "source" | "target"
	>("both");
	const [activeTargetLanguage, setActiveTargetLanguage] =
		React.useState("en-US");
	React.useEffect(() => {
		document.body.dataset.page = "mobile";
		return () => {
			delete document.body.dataset.page;
		};
	}, []);
	React.useEffect(() => {
		const languages = session?.targetLanguages ?? [];
		if (languages.length && !languages.includes(activeTargetLanguage))
			setActiveTargetLanguage(languages[0]);
	}, [activeTargetLanguage, session?.targetLanguages]);

	if (!viewerToken && !channelName)
		return (
			<MobileRoomEntry
				onJoin={async (channelName) => {
					await navigate({ search: { channelName, viewerToken: "" } });
				}}
			/>
		);
	return (
		<MobileViewer
			state={state}
			errorMessage={errorMessage}
			channelName={session?.channelName ?? channelName}
			brandName={session?.brandName}
			brandLogoUrl={session?.brandLogoUrl}
			sourceLanguages={session?.sourceLanguages ?? []}
			targetLanguages={session?.targetLanguages ?? []}
			subtitleRenderMode={session?.subtitleRenderMode ?? "append"}
			lines={lines}
			members={members}
			displayMode={displayMode}
			onDisplayModeChange={setDisplayMode}
			activeTargetLanguage={activeTargetLanguage}
			onActiveTargetLanguageChange={setActiveTargetLanguage}
		/>
	);
}
