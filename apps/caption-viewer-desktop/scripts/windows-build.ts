import { readFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolveDesktopBranding } from "../branding.cjs";

export const DEFAULT_ELECTRON_MIRROR =
	"https://npmmirror.com/mirrors/electron/";

const WINDOWS_X64_MACHINE = 0x8664;
const APP_ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

export const resolveWindowsExecutablePath = (productName: string): string =>
	path.join(APP_ROOT, "release", "win-unpacked", `${productName}.exe`);

export const createWindowsBuildCommand = (
	environment: NodeJS.ProcessEnv = process.env,
) => ({
	executable: "bun",
	args: [
		"x",
		"electron-builder",
		"--config",
		"electron-builder.config.cjs",
		"--win",
		"portable",
		"--x64",
		"--publish",
		"never",
	],
	env: {
		...environment,
		ELECTRON_MIRROR:
			environment.ELECTRON_MIRROR?.trim() || DEFAULT_ELECTRON_MIRROR,
	},
});

export const assertWindowsX64Executable = (executable: Buffer): void => {
	if (executable.length < 70 || executable.toString("ascii", 0, 2) !== "MZ") {
		throw new Error("Windows build did not produce a valid PE executable.");
	}

	const peOffset = executable.readUInt32LE(0x3c);
	if (
		peOffset + 6 > executable.length ||
		executable.toString("ascii", peOffset, peOffset + 4) !== "PE\0\0"
	) {
		throw new Error("Windows build did not produce a valid PE executable.");
	}

	const machine = executable.readUInt16LE(peOffset + 4);
	if (machine !== WINDOWS_X64_MACHINE) {
		throw new Error(
			`Windows build must be x86-64 (PE machine 0x8664), received 0x${machine.toString(16)}.`,
		);
	}
};

export const runWindowsBuild = (): void => {
	const command = createWindowsBuildCommand();
	const executablePath = resolveWindowsExecutablePath(
		resolveDesktopBranding().productName,
	);
	const result = spawnSync(command.executable, command.args, {
		cwd: APP_ROOT,
		env: command.env,
		stdio: "inherit",
	});

	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(`Windows packaging failed with exit code ${result.status}.`);
	}

	assertWindowsX64Executable(readFileSync(executablePath));
	console.log(`Windows x64 package verified: ${executablePath}`);
};

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
	runWindowsBuild();
}
