import {
	createRootRoute,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import type * as React from "react";
import logoUrl from "#/assets/agora-logo.svg?url";
import { getInitialLocale, getMessages, LocaleProvider } from "#/lib/i18n";
import appCss from "../styles.css?inline";

export const Route = createRootRoute({
	loader: () => getInitialLocale(),
	head: ({ loaderData }) => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: getMessages(loaderData).app.title,
			},
		],
		links: [
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com",
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous",
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap",
			},
			{
				rel: "icon",
				type: "image/svg+xml",
				href: logoUrl,
			},
		],
	}),
	component: RootComponent,
});

function RootComponent() {
	return (
		<RootDocument>
			<Outlet />
		</RootDocument>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	const locale = Route.useLoaderData();

	return (
		<html lang={locale}>
			<head>
				<HeadContent />
				<style
					// biome-ignore lint/security/noDangerouslySetInnerHtml: Build-generated CSS is static and prevents an unstyled SSR first paint.
					dangerouslySetInnerHTML={{ __html: appCss }}
				/>
			</head>
			<body>
				<LocaleProvider initialLocale={locale}>{children}</LocaleProvider>
				<Scripts />
			</body>
		</html>
	);
}
