import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { Configuration } from "electron-builder";
import { resolveDesktopBranding } from "../branding.cjs";

export const APP_ID = "io.agora.stt-demo.caption-viewer";
export const DEFAULT_ELECTRON_MIRROR =
	"https://npmmirror.com/mirrors/electron/";
const PRODUCT_NAME = resolveDesktopBranding().productName;
const APP_ROOT = path.resolve(import.meta.dirname, "..");
const RELEASE_DIRECTORY = path.join(APP_ROOT, "release");
const ENTITLEMENTS_PATH = path.join(
	APP_ROOT,
	"build",
	"entitlements.mas.plist",
);
const INHERITED_ENTITLEMENTS_PATH = path.join(
	APP_ROOT,
	"build",
	"entitlements.mas.inherit.plist",
);

export type CommandRunner = (
	command: string,
	args: string[],
	input?: string,
	cwd?: string,
) => string;

const runCommand: CommandRunner = (command, args, input, cwd) =>
	execFileSync(command, args, {
		cwd,
		encoding: "utf8",
		input,
		stdio: ["pipe", "pipe", "pipe"],
	});

export type TestFlightOptions = {
	buildNumber: string;
	provisioningProfile: string;
};

export const resolveElectronMirror = (
	environment: NodeJS.ProcessEnv = process.env,
): string =>
	environment.ELECTRON_MIRROR?.trim() || DEFAULT_ELECTRON_MIRROR;

export const resolveTestFlightOptions = (
	env: NodeJS.ProcessEnv,
	fileExists: (filePath: string) => boolean = existsSync,
): TestFlightOptions => {
	const buildNumber = env.CAPTION_VIEWER_BUILD_NUMBER?.trim();
	if (!buildNumber || !/^[1-9]\d*$/.test(buildNumber)) {
		throw new Error(
			"CAPTION_VIEWER_BUILD_NUMBER must be a positive integer.",
		);
	}

	const profileValue = env.CAPTION_VIEWER_MAS_PROFILE?.trim();
	if (!profileValue) {
		throw new Error(
			"CAPTION_VIEWER_MAS_PROFILE must point to an existing file.",
		);
	}

	const provisioningProfile = path.resolve(profileValue);
	if (!fileExists(provisioningProfile)) {
		throw new Error(
			"CAPTION_VIEWER_MAS_PROFILE must point to an existing file.",
		);
	}

	return { buildNumber, provisioningProfile };
};

const readApplicationIdentifier = (profile: unknown): string | null => {
	if (typeof profile !== "object" || profile === null) {
		return null;
	}

	const entitlements = Reflect.get(profile, "Entitlements");
	if (typeof entitlements !== "object" || entitlements === null) {
		return null;
	}

	const applicationIdentifier = Reflect.get(
		entitlements,
		"com.apple.application-identifier",
	);
	return typeof applicationIdentifier === "string"
		? applicationIdentifier
		: null;
};

export const assertProfileMatchesApp = (profile: unknown): void => {
	const applicationIdentifier = readApplicationIdentifier(profile);
	if (!applicationIdentifier) {
		throw new Error(
			"Provisioning Profile does not contain an application identifier.",
		);
	}

	if (!applicationIdentifier.endsWith(`.${APP_ID}`)) {
		throw new Error(`Provisioning Profile does not match ${APP_ID}.`);
	}
};

export const assertSigningIdentities = (identities: string): void => {
	if (!identities.includes("Apple Distribution:")) {
		throw new Error("Apple Distribution identity was not found.");
	}

	if (!identities.includes("3rd Party Mac Developer Installer:")) {
		throw new Error("Mac Installer Distribution identity was not found.");
	}
};

type SigningIdentities = {
	application: string;
	installer: string;
};

const readIdentityHash = (identities: string, identityName: string): string => {
	const hash = identities
		.split("\n")
		.filter((candidate) => candidate.includes(`"${identityName}`))
		.map((candidate) => candidate.match(/\)\s+([A-Fa-f0-9]{40})\s+"/)?.[1])
		.find((candidate): candidate is string => Boolean(candidate));
	if (!hash) {
		throw new Error(`${identityName} identity hash was not found.`);
	}
	return hash;
};

const readProfileCertificateHashes = (profile: unknown): Set<string> => {
	if (typeof profile !== "object" || profile === null) {
		throw new Error("Provisioning Profile does not contain certificates.");
	}

	const certificates = Reflect.get(profile, "DeveloperCertificates");
	if (!Array.isArray(certificates) || certificates.length === 0) {
		throw new Error("Provisioning Profile does not contain certificates.");
	}

	return new Set(
		certificates.map((certificate) => {
			if (typeof certificate !== "string" || certificate.length === 0) {
				throw new Error("Provisioning Profile contains an invalid certificate.");
			}
			return createHash("sha1")
				.update(Buffer.from(certificate, "base64"))
				.digest("hex")
				.toUpperCase();
		}),
	);
};

export const resolveSigningIdentities = (
	identities: string,
	profile: unknown,
): SigningIdentities => {
	assertSigningIdentities(identities);
	const profileCertificateHashes = readProfileCertificateHashes(profile);
	const application = identities
		.split("\n")
		.filter((candidate) => candidate.includes('"Apple Distribution:'))
		.map((candidate) => candidate.match(/\)\s+([A-Fa-f0-9]{40})\s+"/)?.[1])
		.find(
			(candidate): candidate is string =>
				typeof candidate === "string" &&
				profileCertificateHashes.has(candidate.toUpperCase()),
		);
	if (!application) {
		throw new Error(
			"Installed Apple Distribution identity does not match the Provisioning Profile.",
		);
	}

	return {
		application,
		installer: readIdentityHash(
			identities,
			"3rd Party Mac Developer Installer:",
		),
	};
};

export const assertInstallerSignature = (signature: string): void => {
	if (/untrusted/i.test(signature)) {
		throw new Error("Installer package signature is not trusted.");
	}

	if (!signature.includes("3rd Party Mac Developer Installer:")) {
		throw new Error(
			"Installer package was not signed with a Mac Installer Distribution identity.",
		);
	}
};

const parsePlist = (plist: string, runner: CommandRunner): unknown => {
	const json = runner(
		"/usr/bin/plutil",
		["-convert", "json", "-o", "-", "-"],
		plist,
	);
	return JSON.parse(json) as unknown;
};

const parseProvisioningProfile = (
	plist: string,
	runner: CommandRunner,
): unknown => {
	const entitlementsPlist = runner(
		"/usr/bin/plutil",
		["-extract", "Entitlements", "xml1", "-o", "-", "-"],
		plist,
	);
	const certificateCount = Number.parseInt(
		runner(
			"/usr/bin/plutil",
			["-extract", "DeveloperCertificates", "raw", "-o", "-", "-"],
			plist,
		).trim(),
		10,
	);
	if (!Number.isSafeInteger(certificateCount) || certificateCount < 1) {
		throw new Error("Provisioning Profile does not contain certificates.");
	}
	const developerCertificates = Array.from(
		{ length: certificateCount },
		(_, index) =>
			runner(
				"/usr/bin/plutil",
				[
					"-extract",
					`DeveloperCertificates.${index}`,
					"raw",
					"-o",
					"-",
					"-",
				],
				plist,
			).trim(),
	);
	return {
		Entitlements: parsePlist(entitlementsPlist, runner),
		DeveloperCertificates: developerCertificates,
	};
};

export const decodeProvisioningProfile = (
	profilePath: string,
	runner: CommandRunner = runCommand,
): unknown => {
	let plist: string;
	try {
		plist = runner("/usr/bin/security", [
			"cms",
			"-D",
			"-i",
			profilePath,
		]);
	} catch {
		plist = runner("/usr/bin/openssl", [
			"smime",
			"-inform",
			"der",
			"-verify",
			"-noverify",
			"-in",
			profilePath,
		]);
	}
	return parseProvisioningProfile(plist, runner);
};

type DesktopPackageJson = {
	build?: Configuration;
};

const readBaseBuildConfig = (): Configuration => {
	const packageJson = JSON.parse(
		readFileSync(path.join(APP_ROOT, "package.json"), "utf8"),
	) as DesktopPackageJson;
	if (!packageJson.build) {
		throw new Error("Desktop package.json does not contain a build config.");
	}
	return packageJson.build;
};

export const createTestFlightConfig = (
	options: TestFlightOptions,
): Configuration => {
	const baseConfig = readBaseBuildConfig();
	const { target: _target, ...baseMacConfig } = baseConfig.mac ?? {};

	return {
		...baseConfig,
		appId: APP_ID,
		productName: PRODUCT_NAME,
		buildVersion: options.buildNumber,
		mac: {
			...baseMacConfig,
			extendInfo: {
				...baseMacConfig.extendInfo,
				ITSAppUsesNonExemptEncryption: false,
			},
		},
		mas: {
			...baseMacConfig,
			type: "distribution",
			entitlements: ENTITLEMENTS_PATH,
			entitlementsInherit: INHERITED_ENTITLEMENTS_PATH,
			provisioningProfile: options.provisioningProfile,
		},
	};
};

const hasTrueEntitlement = (entitlements: unknown, key: string): boolean =>
	typeof entitlements === "object" &&
	entitlements !== null &&
	Reflect.get(entitlements, key) === true;

export const assertBuiltArtifactMetadata = (
	entitlements: unknown,
	architectures: string,
): void => {
	if (!hasTrueEntitlement(entitlements, "com.apple.security.app-sandbox")) {
		throw new Error("Signed app is missing com.apple.security.app-sandbox.");
	}
	if (!hasTrueEntitlement(entitlements, "com.apple.security.network.server")) {
		throw new Error("Signed app is missing com.apple.security.network.server.");
	}
	if (
		!hasTrueEntitlement(
			entitlements,
			"com.apple.security.files.user-selected.read-write",
		)
	) {
		throw new Error(
			"Signed app is missing com.apple.security.files.user-selected.read-write.",
		);
	}

	const architectureSet = new Set(architectures.trim().split(/\s+/));
	if (!architectureSet.has("arm64") || !architectureSet.has("x86_64")) {
		throw new Error("Signed app must contain both arm64 and x86_64.");
	}
};

export const assertBuiltInfoPlist = (infoPlist: unknown): void => {
	if (
		typeof infoPlist !== "object" ||
		infoPlist === null ||
		Reflect.get(infoPlist, "ITSAppUsesNonExemptEncryption") !== false
	) {
		throw new Error(
			"Signed app must declare ITSAppUsesNonExemptEncryption=false.",
		);
	}
};

type TestFlightArtifacts = {
	appPath: string;
	pkgPath: string;
};

const frameworkPath = (appPath: string): string =>
	path.join(
		appPath,
		"Contents",
		"Frameworks",
		"Electron Framework.framework",
	);

const frameworkLibraryPaths = (appPath: string): string[] => {
	const libraries = path.join(
		frameworkPath(appPath),
		"Versions",
		"Current",
		"Libraries",
	);
	return [
		"libEGL.dylib",
		"libGLESv2.dylib",
		"libffmpeg.dylib",
		"libvk_swiftshader.dylib",
	].map((fileName) => path.join(libraries, fileName));
};

export const repairMasEntitlementLocations = (
	appPath: string,
	applicationIdentity: string,
	runner: CommandRunner = runCommand,
): void => {
	const unsignedEntitlementTargets = [
		...frameworkLibraryPaths(appPath),
		frameworkPath(appPath),
	];
	for (const target of unsignedEntitlementTargets) {
		runner("/usr/bin/codesign", [
			"--force",
			"--timestamp",
			"--sign",
			applicationIdentity,
			target,
		]);
	}

	runner("/usr/bin/codesign", [
		"--force",
		"--timestamp",
		"--preserve-metadata=identifier,entitlements,requirements,flags",
		"--sign",
		applicationIdentity,
		appPath,
	]);
};

const rebuildInstallerPackage = (
	artifacts: TestFlightArtifacts,
	installerIdentity: string,
	runner: CommandRunner = runCommand,
	replaceFile: (source: string, destination: string) => void = renameSync,
): void => {
	const replacementPath = `${artifacts.pkgPath}.resigned-${process.pid}.pkg`;
	runner("/usr/bin/productbuild", [
		"--sign",
		installerIdentity,
		"--component",
		artifacts.appPath,
		"/Applications",
		replacementPath,
	]);
	replaceFile(replacementPath, artifacts.pkgPath);
};

const resolveArtifacts = (artifactPaths: string[]): TestFlightArtifacts => {
	const pkgPaths = artifactPaths.filter((filePath) => filePath.endsWith(".pkg"));
	if (pkgPaths.length !== 1) {
		throw new Error(
			`Expected one TestFlight .pkg artifact, received ${pkgPaths.length}.`,
		);
	}

	return {
		appPath: path.join(
			RELEASE_DIRECTORY,
			"mas-universal",
			`${PRODUCT_NAME}.app`,
		),
		pkgPath: pkgPaths[0],
	};
};

const verifyArtifacts = (
	artifacts: TestFlightArtifacts,
	runner: CommandRunner = runCommand,
): void => {
	runner("/usr/bin/codesign", [
		"--verify",
		"--deep",
		"--strict",
		"--verbose=2",
		artifacts.appPath,
	]);
	const entitlementsPlist = runner("/usr/bin/codesign", [
		"-d",
		"--entitlements",
		":-",
		artifacts.appPath,
	]);
	const entitlements = parsePlist(entitlementsPlist, runner);
	const infoPlistPath = path.join(
		artifacts.appPath,
		"Contents",
		"Info.plist",
	);
	const infoPlist = JSON.parse(
		runner("/usr/bin/plutil", [
			"-convert",
			"json",
			"-o",
			"-",
			infoPlistPath,
		]),
	) as unknown;
	assertBuiltInfoPlist(infoPlist);
	for (const target of [
		...frameworkLibraryPaths(artifacts.appPath),
		frameworkPath(artifacts.appPath),
	]) {
		const unexpectedEntitlements = runner("/usr/bin/codesign", [
			"-d",
			"--entitlements",
			":-",
			target,
		]);
		if (unexpectedEntitlements.trim()) {
			throw new Error(
				`Non-main executable contains entitlements: ${path.basename(target)}.`,
			);
		}
	}
	assertInstallerSignature(
		runner("/usr/sbin/pkgutil", ["--check-signature", artifacts.pkgPath]),
	);
	const architectures = runner("/usr/bin/lipo", [
		"-archs",
		path.join(
			artifacts.appPath,
			"Contents",
			"MacOS",
			PRODUCT_NAME,
		),
	]);
	assertBuiltArtifactMetadata(entitlements, architectures);
};

const runPreflight = (
	options: TestFlightOptions,
	runner: CommandRunner = runCommand,
): SigningIdentities => {
	const profile = decodeProvisioningProfile(options.provisioningProfile, runner);
	assertProfileMatchesApp(profile);
	return resolveSigningIdentities(
		runner("/usr/bin/security", ["find-identity", "-v"]),
		profile,
	);
};

const main = async (): Promise<void> => {
	const options = resolveTestFlightOptions(process.env);
	const identities = runPreflight(options);
	process.env.ELECTRON_MIRROR = resolveElectronMirror(process.env);
	runCommand("bun", ["run", "build"], undefined, APP_ROOT);

	const { build } = await import("electron-builder");
	const artifactPaths = await build({
		projectDir: APP_ROOT,
		mac: ["mas"],
		universal: true,
		publish: "never",
		config: createTestFlightConfig(options),
	});
	const artifacts = resolveArtifacts(artifactPaths);
	repairMasEntitlementLocations(artifacts.appPath, identities.application);
	rebuildInstallerPackage(artifacts, identities.installer);
	verifyArtifacts(artifacts);

	console.log(
		`TestFlight package verified: ${artifacts.pkgPath} (${APP_ID}, build ${options.buildNumber})`,
	);
};

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	});
}
