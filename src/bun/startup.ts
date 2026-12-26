import { dlopen, ptr } from "bun:ffi";
import { createConnection, createServer } from "node:net";
import { userInfo } from "node:os";
import { dirname, join } from "node:path";
import { isWindows } from "./win32";

export const HIDDEN_FLAG = "--hidden";
export const QUIT_FLAG = "--quit";
// Started again by guard.ts after a crash.
export const RESTARTED_FLAG = "--restarted";
const RUN_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";

function registry(...args: string[]) {
	return Bun.spawnSync(["reg", ...args], { windowsHide: true }).exitCode === 0;
}

export function startsWithWindows(appName: string) {
	return isWindows && registry("query", RUN_KEY, "/v", appName);
}

export function setStartWithWindows(appName: string, enabled: boolean) {
	if (!isWindows) return false;
	if (!enabled) return registry("delete", RUN_KEY, "/v", appName, "/f");
	const launcher = join(dirname(process.execPath), "launcher.exe");
	const command = `"${launcher}" ${HIDDEN_FLAG}`;
	return registry("add", RUN_KEY, "/v", appName, "/d", command, "/f");
}

// The launcher doesn't pass its arguments on, so read them from the launcher itself.
export function launchFlag() {
	if (!isWindows) return "";
	const QUERY_LIMITED_INFORMATION = 0x1000;
	const COMMAND_LINE_INFORMATION = 60;
	const TEXT_START = 16;
	const kernel32 = dlopen("kernel32.dll", {
		OpenProcess: { args: ["u32", "bool", "u32"], returns: "u64" },
		CloseHandle: { args: ["u64"], returns: "bool" },
	}).symbols;
	const ntdll = dlopen("ntdll.dll", {
		NtQueryInformationProcess: {
			args: ["u64", "u32", "ptr", "u32", "ptr"],
			returns: "i32",
		},
	}).symbols;

	const launcher = kernel32.OpenProcess(QUERY_LIMITED_INFORMATION, false, process.ppid);
	if (!launcher) return "";
	const bytes = new Uint8Array(4096);
	const status = ntdll.NtQueryInformationProcess(
		launcher,
		COMMAND_LINE_INFORMATION,
		ptr(bytes),
		bytes.length,
		ptr(new Uint32Array(1)),
	);
	kernel32.CloseHandle(launcher);
	if (status !== 0) return "";
	const buffer = Buffer.from(bytes.buffer);
	const commandLine = buffer.toString(
		"utf16le",
		TEXT_START,
		TEXT_START + buffer.readUInt16LE(0),
	);
	return [HIDDEN_FLAG, QUIT_FLAG, RESTARTED_FLAG].find((flag) => commandLine.trimEnd().endsWith(flag)) ?? "";
}

let guard: ReturnType<typeof Bun.spawn> | undefined;

// Starts the small program that opens EvoKey again if it crashes.
export function startGuard() {
	if (!isWindows || guard) return;
	try {
		const script = join(import.meta.dir, "guard.ts");
		guard = Bun.spawn([process.execPath, "--smol", script, String(process.pid), RESTARTED_FLAG], {
			detached: true,
			stdio: ["ignore", "ignore", "ignore"],
			windowsHide: true,
		});
		guard.unref();
	} catch (error) {
		console.error("Could not start the guard:", error);
	}
}

export function stopGuard() {
	guard?.kill();
}

export type LaunchCommand = "show" | "quit";

// Resolves to false if EvoKey is already running, after passing the command to that
// copy. For "quit", it first waits until the other copy has closed.
export function claimSingleInstance(
	appName: string,
	command: LaunchCommand,
	onCommand: (command: LaunchCommand) => void,
) {
	const name = `${appName}-${userInfo().username}`;
	const address = isWindows ? `\\\\.\\pipe\\${name}` : join("/tmp", `${name}.sock`);
	return new Promise<boolean>((resolve) => {
		const connection = createConnection(address);
		let isConnected = false;
		connection.on("connect", () => {
			isConnected = true;
			connection.write(command);
			if (command !== "quit") setTimeout(() => resolve(false), 200);
		});
		connection.on("close", () => {
			if (isConnected) resolve(false);
		});
		connection.on("error", () => {
			if (isConnected) return;
			const server = createServer((socket) => {
				socket.on("error", () => {});
				socket.on("data", (data) => onCommand(data.toString() === "quit" ? "quit" : "show"));
			});
			server.on("error", (error) => console.error("Single instance check:", error));
			server.listen(address);
			resolve(true);
		});
	});
}
